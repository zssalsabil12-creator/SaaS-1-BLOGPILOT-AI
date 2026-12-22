/**
 * Competitor evidence collection (Phase 7).
 *
 * Flow: Competitor Watch → serp-intelligence facade → provider(s) →
 * normalize → CompetitorInsight rows. Page fetches are SSRF-guarded
 * (validateFetchUrl), bounded (count + bytes + timeout), and cached.
 * No second SERP system, no direct search-engine scraping.
 */

import { buildSerpIntelligence } from '@/lib/serp-intelligence';
import { fetchPageSnapshot } from '@/lib/scraper';
import { validateFetchUrl } from '@/lib/url-validator';
import { cacheGet, cacheSet, hashKeyParts } from '@/lib/cache';
import { sameDomain } from './normalize';
import { extractPageEvidence, commercialBucket, type PageEvidence } from './evidence';

/** Freshness policy: evidence older than this is reported as possibly stale. */
export const INSIGHT_STALE_DAYS = 14;
/** Cost guards: bounded keywords, pages, and bytes per analysis. */
export const MAX_KEYWORDS_PER_ANALYSIS = 8;
export const MAX_PAGES_PER_KEYWORD = 2;
export const PAGE_MAX_BYTES = 1_500_000;
const EVIDENCE_CACHE_TTL_SEC = 24 * 3600;

export type EvidenceSource = 'SERP_PROVIDER' | 'DIRECT_PAGE_FETCH' | 'USER_INPUT' | 'GSC_SNAPSHOT' | 'DERIVED';

export interface CollectedKeyword {
  keyword: string;
  serpPosition: number | null;
  competitorUrl: string | null;
  competitorTitle: string | null;
  evidence: PageEvidence | null;
  evidenceSource: EvidenceSource;
  cached: boolean;
}

export interface CollectionStats {
  keywords: number;
  serpHits: number;
  pagesFetched: number;
  pagesCached: number;
  errors: string[];
  durationMs: number;
  truncated: boolean;
}

/** Exported for security tests (SSRF/size/timeout behavior without SERP). */
export async function fetchEvidencePage(url: string): Promise<{ evidence: PageEvidence | null; cached: boolean; error: string | null }> {
  const cacheKey = `compsnap:v1:${hashKeyParts(url)}`;
  const cached = await cacheGet<PageEvidence>(cacheKey);
  if (cached) return { evidence: cached, cached: true, error: null };

  const check = await validateFetchUrl(url);
  if (!check.ok) {
    return { evidence: null, cached: false, error: `Blocked unsafe competitor URL: ${check.error}` };
  }
  const snap = await fetchPageSnapshot(url, { maxBytes: PAGE_MAX_BYTES });
  if (snap.status <= 0) {
    return { evidence: null, cached: false, error: 'Competitor page fetch failed or exceeded the size cap' };
  }
  const evidence = extractPageEvidence(snap);
  await cacheSet(cacheKey, evidence, EVIDENCE_CACHE_TTL_SEC);
  return { evidence, cached: false, error: null };
}

/**
 * Collect evidence for ONE keyword against a competitor domain.
 * SERP positions come from the cached facade; only matched competitor
 * result URLs are fetched (bounded), everything else is skipped.
 */
export async function collectKeywordEvidence(
  keyword: string,
  competitorDomain: string,
  userId?: string,
): Promise<{ collected: CollectedKeyword; stats: Pick<CollectionStats, 'serpHits' | 'pagesFetched' | 'pagesCached' | 'errors'> }> {
  const errors: string[] = [];
  let pagesFetched = 0;
  let pagesCached = 0;

  let intel;
  try {
    intel = await buildSerpIntelligence(keyword, { numResults: 10, userId });
  } catch (err) {
    return {
      collected: { keyword, serpPosition: null, competitorUrl: null, competitorTitle: null, evidence: null, evidenceSource: 'SERP_PROVIDER', cached: false },
      stats: { serpHits: 0, pagesFetched: 0, pagesCached: 0, errors: [`SERP lookup failed: ${err instanceof Error ? err.message : 'unknown'}`] },
    };
  }

  const matches = intel.competitors.filter(c => sameDomain(c.url, competitorDomain)).slice(0, MAX_PAGES_PER_KEYWORD);
  if (matches.length === 0) {
    return {
      collected: { keyword, serpPosition: null, competitorUrl: null, competitorTitle: null, evidence: null, evidenceSource: 'SERP_PROVIDER', cached: false },
      stats: { serpHits: 0, pagesFetched: 0, pagesCached: 0, errors },
    };
  }

  const first = matches[0];
  let evidence: PageEvidence | null = null;
  let cached = false;
  for (const m of matches) {
    const res = await fetchEvidencePage(m.url);
    if (res.evidence) {
      evidence = res.evidence;
      cached = res.cached;
      if (res.cached) pagesCached += 1; else pagesFetched += 1;
      break;
    }
    if (res.error) errors.push(res.error);
    pagesFetched += 1;
  }

  return {
    collected: {
      keyword,
      serpPosition: first.position,
      competitorUrl: first.url,
      competitorTitle: first.title ?? null,
      evidence,
      evidenceSource: evidence ? 'DIRECT_PAGE_FETCH' : 'SERP_PROVIDER',
      cached,
    },
    stats: { serpHits: matches.length, pagesFetched, pagesCached, errors },
  };
}

/** Normalize a keyword list: trim, drop empties/dupes, enforce the cap. */
export function normalizeKeywordList(keywords: string[], max: number = MAX_KEYWORDS_PER_ANALYSIS): { list: string[]; truncated: boolean } {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const k of keywords) {
    const t = (k || '').trim().toLowerCase().slice(0, 200);
    if (!t || seen.has(t)) continue;
    seen.add(t);
    list.push(t);
  }
  return { list: list.slice(0, max), truncated: list.length > max };
}
