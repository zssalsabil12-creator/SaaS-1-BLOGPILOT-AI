/**
 * Competitor tracking service (Phase 7): CRUD + bounded analysis runs.
 *
 * Analysis orchestration per competitor:
 *   resolve keywords (caller list, else user's top GSC queries + article
 *   target keywords) → collectKeywordEvidence per keyword (SERP facade +
 *   bounded page fetch) → upsert CompetitorInsight (current→previous on
 *   change) → update competitor status + observability stats.
 * Tenant ownership is enforced on every query; foreign ids yield 404.
 */

import prisma from '@/lib/prisma';
import { normalizeDomain } from './normalize';
import { collectKeywordEvidence, normalizeKeywordList, MAX_KEYWORDS_PER_ANALYSIS as COLLECT_MAX_KEYWORDS, type CollectionStats } from './collect';
import { commercialBucket } from './evidence';

/** Re-exported so routes share the collector's cap (single source of truth). */
export { MAX_KEYWORDS_PER_ANALYSIS } from './collect';

export const MAX_COMPETITORS_PER_SITE = 5;

export interface CompetitorDTO {
  id: string;
  domain: string;
  name: string | null;
  siteId: string | null;
  enabled: boolean;
  lastAnalyzedAt: string | null;
  lastAnalysisStatus: string | null;
  lastAnalysisError: string | null;
  insightCount: number;
  createdAt: string;
}

function toDTO(c: {
  id: string; domain: string; name: string | null; siteId: string | null;
  enabled: boolean; lastAnalyzedAt: Date | null; lastAnalysisStatus: string | null;
  lastAnalysisError: string | null; createdAt: Date; _count: { insights: number };
}): CompetitorDTO {
  return {
    id: c.id,
    domain: c.domain,
    name: c.name,
    siteId: c.siteId,
    enabled: c.enabled,
    lastAnalyzedAt: c.lastAnalyzedAt ? c.lastAnalyzedAt.toISOString() : null,
    lastAnalysisStatus: c.lastAnalysisStatus,
    lastAnalysisError: c.lastAnalysisError,
    insightCount: c._count.insights,
    createdAt: c.createdAt.toISOString(),
  };
}

function notFound(): Error {
  return Object.assign(new Error('Competitor not found'), { statusCode: 404 });
}

export async function listCompetitors(userId: string, siteId?: string | null): Promise<CompetitorDTO[]> {
  const rows = await prisma.competitor.findMany({
    where: { userId, ...(siteId !== undefined ? { siteId } : {}) },
    include: { _count: { select: { insights: true } } },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return rows.map(toDTO);
}

export async function createCompetitor(
  userId: string,
  input: { domain: string; siteId?: string | null; name?: string },
): Promise<CompetitorDTO> {
  const domain = normalizeDomain(input.domain);
  if (!domain) {
    throw Object.assign(new Error('Enter a valid public website domain (e.g. example.com).'), { statusCode: 400 });
  }
  let siteId: string | null = input.siteId ?? null;
  if (siteId) {
    const site = await prisma.connectedSite.findFirst({ where: { id: siteId, userId }, select: { id: true } });
    if (!site) throw Object.assign(new Error('Site not found'), { statusCode: 404 });
  }
  const existing = await prisma.competitor.findUnique({ where: { userId_domain: { userId, domain } } });
  if (existing) {
    throw Object.assign(new Error(`“${domain}” is already tracked.`), { statusCode: 409 });
  }
  if (siteId) {
    const count = await prisma.competitor.count({ where: { userId, siteId } });
    if (count >= MAX_COMPETITORS_PER_SITE) {
      throw Object.assign(
        new Error(`This site already tracks ${MAX_COMPETITORS_PER_SITE} competitors — remove one first.`),
        { statusCode: 409 },
      );
    }
  }
  const row = await prisma.competitor.create({
    data: { userId, siteId, domain, name: (input.name || '').trim().slice(0, 120) || null },
    include: { _count: { select: { insights: true } } },
  });
  return toDTO(row);
}

export async function updateCompetitor(
  userId: string,
  id: string,
  patch: { name?: string | null; enabled?: boolean },
): Promise<CompetitorDTO> {
  const existing = await prisma.competitor.findFirst({ where: { id, userId } });
  if (!existing) throw notFound();
  const row = await prisma.competitor.update({
    where: { id },
    data: {
      ...(patch.name !== undefined ? { name: patch.name?.trim().slice(0, 120) || null } : {}),
      ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
    },
    include: { _count: { select: { insights: true } } },
  });
  return toDTO(row);
}

export async function deleteCompetitor(userId: string, id: string): Promise<void> {
  const existing = await prisma.competitor.findFirst({ where: { id, userId }, select: { id: true } });
  if (!existing) throw notFound();
  // Insights cascade via FK; opportunities referencing the competitor survive
  // as historical records (their evidence payloads are self-contained).
  await prisma.competitor.delete({ where: { id } });
}

/** Default keyword set: top GSC queries + article target keywords, bounded. */
async function defaultKeywords(userId: string, siteId: string | null): Promise<string[]> {
  const [queries, articles] = await Promise.all([
    prisma.gscSnapshot.findMany({
      where: { userId, ...(siteId ? { siteId } : {}), dimension: 'query' },
      select: { key: true, impressions: true },
      orderBy: { impressions: 'desc' },
      take: 30,
    }),
    prisma.article.findMany({
      where: { userId, ...(siteId ? { siteId } : {}), targetKeyword: { not: null } },
      select: { targetKeyword: true },
      take: 30,
    }),
  ]);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const q of queries) {
    const t = q.key.trim().toLowerCase();
    if (t && !seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
    if (out.length >= COLLECT_MAX_KEYWORDS) break;
  }
  for (const a of articles) {
    const t = (a.targetKeyword || '').trim().toLowerCase();
    if (t && !seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
    if (out.length >= COLLECT_MAX_KEYWORDS) break;
  }
  return out;
}

export interface AnalysisResult {
  competitorId: string;
  keywords: number;
  insightsUpserted: number;
  stats: CollectionStats & { durationMs: number };
  analyzedAt: string;
}

export async function analyzeCompetitor(
  userId: string,
  competitorId: string,
  opts?: { keywords?: string[] },
): Promise<AnalysisResult> {
  const started = Date.now();
  const competitor = await prisma.competitor.findFirst({ where: { id: competitorId, userId } });
  if (!competitor) throw notFound();

  const requested = opts?.keywords && opts.keywords.length > 0
    ? normalizeKeywordList(opts.keywords)
    : { list: await defaultKeywords(userId, competitor.siteId), truncated: false };

  const stats: CollectionStats = { keywords: 0, serpHits: 0, pagesFetched: 0, pagesCached: 0, errors: [], durationMs: 0, truncated: requested.truncated };
  let insightsUpserted = 0;

  try {
    for (const keyword of requested.list) {
      stats.keywords += 1;
      const { collected, stats: s } = await collectKeywordEvidence(keyword, competitor.domain, userId);
      stats.serpHits += s.serpHits;
      stats.pagesFetched += s.pagesFetched;
      stats.pagesCached += s.pagesCached;
      stats.errors.push(...s.errors);

      const prev = await prisma.competitorInsight.findUnique({
        where: { competitorId_keyword: { competitorId: competitor.id, keyword } },
      });
      const positionChanged = prev?.position !== undefined && prev.position !== collected.serpPosition;
      await prisma.competitorInsight.upsert({
        where: { competitorId_keyword: { competitorId: competitor.id, keyword } },
        create: {
          userId,
          siteId: competitor.siteId,
          competitorId: competitor.id,
          keyword,
          competitorUrl: collected.competitorUrl,
          position: collected.serpPosition,
          title: collected.competitorTitle,
          headings: collected.evidence ? collected.evidence.headings : undefined,
          wordCount: collected.evidence?.wordCount,
          hasFaq: collected.evidence?.hasFaq ?? false,
          hasTable: collected.evidence?.hasTable ?? false,
          hasComparison: collected.evidence?.hasComparison ?? false,
          hasPricing: collected.evidence?.hasPricing ?? false,
          hasCta: collected.evidence?.hasCta ?? false,
          commercialIntent: collected.evidence ? commercialBucket(collected.evidence.commercialScore) : null,
          source: collected.evidenceSource,
          evidenceJson: collected.evidence
            ? {
                h1: collected.evidence.h1,
                freshnessYear: collected.evidence.freshnessYear,
                commercialScore: collected.evidence.commercialScore,
                commercialSignals: collected.evidence.commercialSignals,
                cached: collected.cached,
              }
            : undefined,
        },
        update: {
          competitorUrl: collected.competitorUrl,
          position: collected.serpPosition,
          title: collected.competitorTitle,
          headings: collected.evidence ? collected.evidence.headings : undefined,
          wordCount: collected.evidence?.wordCount,
          hasFaq: collected.evidence?.hasFaq ?? false,
          hasTable: collected.evidence?.hasTable ?? false,
          hasComparison: collected.evidence?.hasComparison ?? false,
          hasPricing: collected.evidence?.hasPricing ?? false,
          hasCta: collected.evidence?.hasCta ?? false,
          commercialIntent: collected.evidence ? commercialBucket(collected.evidence.commercialScore) : null,
          source: collected.evidenceSource,
          capturedAt: new Date(),
          previousPosition: positionChanged ? (prev?.position ?? null) : prev?.previousPosition ?? null,
          previousCapturedAt: positionChanged ? (prev?.capturedAt ?? null) : prev?.previousCapturedAt ?? null,
          evidenceJson: collected.evidence
            ? {
                h1: collected.evidence.h1,
                freshnessYear: collected.evidence.freshnessYear,
                commercialScore: collected.evidence.commercialScore,
                commercialSignals: collected.evidence.commercialSignals,
                cached: collected.cached,
              }
            : undefined,
        },
      });
      insightsUpserted += 1;
    }
    stats.durationMs = Date.now() - started;
    await prisma.competitor.update({
      where: { id: competitor.id },
      data: { lastAnalyzedAt: new Date(), lastAnalysisStatus: 'ok', lastAnalysisError: null },
    });
  } catch (err) {
    stats.durationMs = Date.now() - started;
    const message = err instanceof Error ? err.message : 'Analysis failed';
    await prisma.competitor.update({
      where: { id: competitor.id },
      data: { lastAnalyzedAt: new Date(), lastAnalysisStatus: 'error', lastAnalysisError: message.slice(0, 500) },
    }).catch(() => {});
    throw err;
  }

  return { competitorId: competitor.id, keywords: stats.keywords, insightsUpserted, stats, analyzedAt: new Date().toISOString() };
}
