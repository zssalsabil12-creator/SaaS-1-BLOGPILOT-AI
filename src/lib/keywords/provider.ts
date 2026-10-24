/**
 * Keyword-data provider abstraction (Phase 4).
 *
 * Layers: keyword page / score route → facade (getKeywordData) → registered
 * provider adapter → external API. All provider I/O stays server-side; keys
 * never reach the client.
 *
 * Registered adapters: DataForSEO (live Google Ads search volume, gated by
 * DATAFORSEO_LOGIN / DATAFORSEO_PASSWORD — see ./dataforseo.ts). When no
 * adapter is configured every surface shows the honest no-provider badge and
 * keeps intent/revenue scoring; metrics are never fabricated.
 */

import { cacheGet, cacheSet, hashKeyParts } from '@/lib/cache';
import { dataForSeoKeywordProvider } from './dataforseo';
import { semrushKeywordProvider } from './semrush';

export interface KeywordLocale {
  /** ISO 3166-1 alpha-2, e.g. 'US'. */
  country: string;
  /** ISO 639-1, e.g. 'en'. */
  language: string;
}

export interface KeywordMetrics {
  volume: number | null;
  difficulty: number | null;
  cpc: number | null;
}

export interface KeywordDataProvider {
  readonly id: string;
  readonly label: string;
  isConfigured(): boolean;
  getMetrics(keyword: string, locale: KeywordLocale): Promise<KeywordMetrics | null>;
}

export interface KeywordDataResult {
  metrics: KeywordMetrics | null;
  provider: { id: string; label: string } | null;
  fromCache: boolean;
  cachedAt: string | null;
}

/** 7 days — search volume moves slowly; provider calls are expensive. */
export const KEYWORD_CACHE_TTL_SEC = 7 * 86_400;

const providers: KeywordDataProvider[] = [];

/** Extension point for Phase 4+ provider adapters. Duplicate ids throw. */
export function registerKeywordProvider(provider: KeywordDataProvider): void {
  if (providers.some((p) => p.id === provider.id)) {
    throw new Error(`Keyword provider already registered: ${provider.id}`);
  }
  providers.push(provider);
}

// Production adapter: DataForSEO live search volume. dataforseo.ts only
// imports *types* from this module, so there is no runtime cycle. Guarded for
// HMR re-execution in dev.
try {
  registerKeywordProvider(dataForSeoKeywordProvider);
} catch {
  // Duplicate id on hot-module re-execution — the adapter is already live.
}

// Optional Semrush v4 SEO API fallback. It stays dormant unless a compatible
// key is explicitly configured; provider requests are unit-billed by Semrush.
try {
  registerKeywordProvider(semrushKeywordProvider);
} catch {
  // Duplicate id on hot-module re-execution — the adapter is already live.
}

export function configuredProviders(): Array<{ id: string; label: string }> {
  return providers.filter((p) => {
    try {
      return p.isConfigured();
    } catch {
      return false;
    }
  }).map((p) => ({ id: p.id, label: p.label }));
}

export function normalizeKeyword(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 200);
}

function isValidMetrics(m: KeywordMetrics | null): m is KeywordMetrics {
  if (!m || typeof m !== 'object') return false;
  for (const v of [m.volume, m.difficulty, m.cpc]) {
    if (v !== null && (!Number.isFinite(v) || (v as number) < 0)) return false;
  }
  return true;
}

/**
 * Facade: per-provider cache → configured providers in registration order
 * (first valid metrics win; failures fall through) → validated metrics.
 * Never throws for provider/cache failures: returns null metrics so the
 * keyword page keeps working on intent scoring alone.
 */
export async function getKeywordData(keyword: string, locale: KeywordLocale): Promise<KeywordDataResult> {
  const normalized = normalizeKeyword(keyword);
  if (normalized.length < 2) {
    return { metrics: null, provider: null, fromCache: false, cachedAt: null };
  }

  const live = providers.filter((p) => {
    try {
      return p.isConfigured();
    } catch {
      return false;
    }
  });
  if (live.length === 0) {
    return { metrics: null, provider: null, fromCache: false, cachedAt: null };
  }

  for (const provider of live) {
    const cacheKey = `kwdata:v1:${provider.id}:${hashKeyParts(normalized, locale.country, locale.language)}`;
    const cached = await cacheGet<{ metrics: KeywordMetrics; at: string }>(cacheKey);
    if (cached && isValidMetrics(cached.metrics)) {
      return { metrics: cached.metrics, provider: { id: provider.id, label: provider.label }, fromCache: true, cachedAt: cached.at };
    }

    let metrics: KeywordMetrics | null = null;
    try {
      const raw = await provider.getMetrics(normalized, locale);
      metrics = isValidMetrics(raw) ? raw : null; // malformed → null, never zeros
    } catch (err) {
      console.warn(`[keywords] provider ${provider.id} failed:`, err instanceof Error ? err.message : err);
      continue; // fall through to the next configured provider
    }

    if (metrics) {
      await cacheSet(cacheKey, { metrics, at: new Date().toISOString() }, KEYWORD_CACHE_TTL_SEC);
      return { metrics, provider: { id: provider.id, label: provider.label }, fromCache: false, cachedAt: new Date().toISOString() };
    }
  }

  return { metrics: null, provider: { id: live[0].id, label: live[0].label }, fromCache: false, cachedAt: null };
}
