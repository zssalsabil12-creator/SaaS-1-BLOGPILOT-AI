/**
 * Google PageSpeed Insights API client (server-side only).
 *
 * Docs: https://developers.google.com/speed/docs/insights/v5/get-started
 *
 * This client performs a REAL Lighthouse + CrUX analysis on Google's
 * infrastructure. It never fabricates TTFB, scores, Core Web Vitals,
 * accessibility, or SEO values: every number below comes from the live
 * `runPagespeed` response (or is honestly absent when the API cannot provide
 * it).
 *
 * The API key (PAGESPEED_API_KEY) is read ONLY on the server and is
 * intentionally never embedded in any client payload or logged.
 *
 * The API key is OPTIONAL for occasional use: Google allows limited keyless
 * requests. When no key is configured we still request a real Lighthouse
 * result, but mark configured=false so the UI can explain the lower quota.
 * We never stub a fake score or substitute the local heuristic checker.
 */

import { env } from '@/lib/env';
import { cacheGet, cacheSet, hashKeyParts } from '@/lib/cache';

const PSI_ENDPOINT =
  process.env.PAGESPEED_API_BASE_URL ||
  'https://www.googleapis.com/pagespeedonline/v5/runPagespeed';

// PageSpeed quotas apply to the Google project, not an individual URL. Keep
// a short cache-backed cooldown after a 429. It is shared across instances
// when the configured cache driver is Redis, and still protects warm instances
// when the cache driver is in-memory.
const PSI_RATE_LIMIT_CACHE_KEY = 'pagespeed-insights:quota-cooldown:v1';

export type PageSpeedStrategy = 'mobile' | 'desktop';

export interface PageSpeedMetric {
  /** Lab value from lighthouseResult.audits[<metric>].numericValue (ms or unit). */
  value: number | null;
  /** Human label from the audit (e.g. "1.2 s"). */
  label: string | null;
  /** Display unit from the audit. */
  unit?: string;
}

export interface PageSpeedScores {
  performance: number | null;
  accessibility: number | null;
  bestPractices: number | null;
  seo: number | null;
}

export interface PageSpeedFieldExperience {
  /** overall_category, e.g. "FAST" / "AVERAGE" / "SLOW" (or absent). */
  overallCategory: string | null;
  /** Real CrUX metrics, keyed by metric name. */
  metrics: Record<string, { percentile: number | null; category: string | null }>;
}

export interface PageSpeedResult {
  configured: boolean;
  /** Whether this response came from a fresh request or cache fallback. */
  cacheStatus?: 'live' | 'cached' | 'stale';
  /** Present only when a stale result is served because Google is unavailable. */
  cacheNotice?: string;
  url: string;
  strategy: PageSpeedStrategy;
  fetchedAt: string;
  /** Lighthouse category scores (0-100), null when the category was not run. */
  scores: PageSpeedScores;
  /** Lab metrics: LCP, INP, CLS, TBT, FCP, Speed Index, TTFB. */
  lab: {
    lcp: PageSpeedMetric;
    inp: PageSpeedMetric;
    cls: PageSpeedMetric;
    tbt: PageSpeedMetric;
    fcp: PageSpeedMetric;
    speedIndex: PageSpeedMetric;
    ttfb: PageSpeedMetric;
  };
  /** Real-user field data (CrUX) and origin-level field data. */
  field: PageSpeedFieldExperience;
  originField: PageSpeedFieldExperience;
  /** Raw Lighthouse audit ids whose score failed (truthful signal for UIs). */
  failingAudits: string[];
}

export function isPageSpeedConfigured(): boolean {
  return !!env('PAGESPEED_API_KEY') || !!env('GOOGLE_PAGESPEED_API_KEY');
}

/** Parse both Retry-After formats: delta-seconds and an HTTP date. */
function getRetryAfterSeconds(header: string | null): number {
  if (!header?.trim()) return 60;

  const seconds = Number(header);
  if (Number.isFinite(seconds)) {
    return Math.max(1, Math.min(3600, Math.ceil(seconds)));
  }

  const retryAt = Date.parse(header);
  if (Number.isFinite(retryAt)) {
    return Math.max(1, Math.min(3600, Math.ceil((retryAt - Date.now()) / 1000)));
  }

  return 60;
}

/**
 * Run a real PageSpeed Insights analysis for a URL + strategy.
 *
 * Throws `PageSpeedUnavailableError` when Google rejects the request so the
 * route can map it to an honest HTTP status. Returns live Lighthouse data when
 * the analysis succeeds; configured=false indicates that a keyless request was used.
 */
export async function measurePageSpeed(
  url: string,
  strategy: PageSpeedStrategy = 'mobile',
): Promise<PageSpeedResult> {
  const key = env('PAGESPEED_API_KEY') || env('GOOGLE_PAGESPEED_API_KEY');
  const cacheHash = hashKeyParts(url, strategy);
  const cacheKey = `pagespeed-insights:v2:${cacheHash}`;
  const staleCacheKey = `pagespeed-insights:stale:v1:${cacheHash}`;
  const legacyCacheKey = `pagespeed-insights:v1:${cacheHash}`;
  const cached = await cacheGet<PageSpeedResult>(cacheKey);
  if (cached) return { ...cached, configured: Boolean(key), cacheStatus: 'cached' };

  // Keep the last successful real Google result separately. Also read the
  // previous 30-minute cache during rollout so existing warm cache entries
  // can be reused instead of being discarded after the cache-key version bump.
  const stale =
    (await cacheGet<PageSpeedResult>(staleCacheKey)) ??
    (await cacheGet<PageSpeedResult>(legacyCacheKey));
  const staleFallback = (notice: string): PageSpeedResult | null =>
    stale
      ? { ...stale, configured: Boolean(key), cacheStatus: 'stale', cacheNotice: notice }
      : null;

  // A recent Google 429 is project-wide. Honor its Retry-After window before
  // making another billable/quota-consuming request, even for a different URL.
  const quotaCooldown = await cacheGet<{ retryAt: number }>(PSI_RATE_LIMIT_CACHE_KEY);
  const cooldownSeconds = quotaCooldown && Number.isFinite(quotaCooldown.retryAt)
    ? Math.ceil((quotaCooldown.retryAt - Date.now()) / 1000)
    : 0;
  if (cooldownSeconds > 0) {
    const retryAfterSeconds = Math.min(3600, cooldownSeconds);
    const fallback = staleFallback(
      `Google PageSpeed recently rate-limited this project. Showing the last successful measurement; retry in about ${retryAfterSeconds} seconds. This is not a new test.`,
    );
    if (fallback) return fallback;
    throw new PageSpeedUnavailableError(
      `Google PageSpeed is still rate-limiting this project. Please retry in about ${retryAfterSeconds} seconds.`,
      429,
      retryAfterSeconds,
    );
  }

  const params = new URLSearchParams({ url, strategy });
  // Google accepts a limited number of PageSpeed requests without a key.
  // Add the server-side key when configured to improve quota and reliability.
  if (key) params.set('key', key);
  // Request all four categories in one call to conserve quota/server load.
  for (const c of ['performance', 'accessibility', 'best-practices', 'seo']) {
    params.append('category', c);
  }

  let res: Response;
  try {
    res = await fetch(`${PSI_ENDPOINT}?${params.toString()}`, {
      method: 'GET',
      // PSI genuinely loads the page in a browser; allow up to 90 seconds.
      signal: AbortSignal.timeout(90_000),
      headers: { Accept: 'application/json' },
    });
  } catch {
    const fallback = staleFallback('Google PageSpeed could not be reached. Showing the last successful measurement; run a new test when the service is available.');
    if (fallback) return fallback;
    throw new PageSpeedUnavailableError('Google PageSpeed Insights is temporarily unreachable. Please try again later.', 503);
  }

  if (res.status === 400) {
    const body = await res.json().catch(() => ({}));
    const errMsg =
      body?.error?.message ||
      'PageSpeed Insights rejected the request — check the URL is public and well-formed.';
    throw new PageSpeedUnavailableError(errMsg, 400);
  }
  if (res.status === 403 && !key) {
    throw new PageSpeedUnavailableError(
      'Google PageSpeed Insights rejected this unauthenticated request. Add PAGESPEED_API_KEY in the server environment to enable reliable automated checks.',
      503,
    );
  }
  if (res.status === 403) {
    throw new PageSpeedUnavailableError(
      'PageSpeed Insights API key invalid or quota exceeded (HTTP 403).',
      503,
    );
  }
  if (res.status === 429) {
    const retryAfterSeconds = getRetryAfterSeconds(res.headers.get('retry-after'));
    await cacheSet(
      PSI_RATE_LIMIT_CACHE_KEY,
      { retryAt: Date.now() + retryAfterSeconds * 1000 },
      retryAfterSeconds,
    );
    const fallback = staleFallback(
      `Google rate-limited this request. Showing the last successful measurement from the date shown below; this is not a new test. Retry in about ${retryAfterSeconds} seconds.`,
    );
    if (fallback) return fallback;
    throw new PageSpeedUnavailableError(
      'PageSpeed Insights rate limit reached. The retry window is being respected to avoid repeated requests against Google. Please wait before trying again.',
      429,
      retryAfterSeconds,
    );
  }
  if (!res.ok) {
    if (res.status >= 500) {
      const fallback = staleFallback('Google PageSpeed is temporarily unavailable. Showing the last successful measurement from the date shown below.');
      if (fallback) return fallback;
    }
    throw new PageSpeedUnavailableError(
      `PageSpeed Insights API error (HTTP ${res.status}).`,
      503,
    );
  }

  const data = await res.json();
  const lighthouse = data?.lighthouseResult;
  const categories = lighthouse?.categories || {};
  const audits = lighthouse?.audits || {};

  const score = (key: string): number | null => {
    const s = categories[key]?.score;
    return typeof s === 'number' ? Math.round(s * 100) : null;
  };

  const metric = (id: string): PageSpeedMetric => {
    const a = audits[id];
    if (!a) return { value: null, label: null };
    const numeric = typeof a.numericValue === 'number' ? a.numericValue : null;
    return { value: numeric, label: a.displayValue ?? null, unit: a?.details?.type };
  };

  const fieldOf = (obj: any): PageSpeedFieldExperience => {
    if (!obj) return { overallCategory: null, metrics: {} };
    const metrics: PageSpeedFieldExperience['metrics'] = {};
    for (const [k, v] of Object.entries<any>(obj.metrics || {})) {
      metrics[k] = {
        percentile: typeof v?.percentile === 'number' ? v.percentile : null,
        category: v?.category ?? null,
      };
    }
    return { overallCategory: obj.overall_category ?? null, metrics };
  };

  const failingAudits = Object.values<any>(audits)
    .filter((a) => a && a.score === 0 && a.scoreDisplayMode !== 'notApplicable')
    .slice(0, 25)
    .map((a) => a.id);

  const result: PageSpeedResult = {
    configured: Boolean(key),
    cacheStatus: 'live',
    url,
    strategy,
    fetchedAt: new Date().toISOString(),
    scores: {
      performance: score('performance'),
      accessibility: score('accessibility'),
      bestPractices: score('best-practices'),
      seo: score('seo'),
    },
    lab: {
      lcp: metric('largest-contentful-paint'),
      inp: metric('interaction-to-next-paint'),
      cls: metric('cumulative-layout-shift'),
      tbt: metric('total-blocking-time'),
      fcp: metric('first-contentful-paint'),
      speedIndex: metric('speed-index'),
      ttfb: metric('server-response-time'),
    },
    field: fieldOf(data?.loadingExperience),
    originField: fieldOf(data?.originLoadingExperience),
    failingAudits,
  };

  // Cache successful real Google responses for six hours to reduce repeat
  // quota consumption. Keep a seven-day stale copy for transparent fallback
  // during Google 429 / 5xx / network incidents.
  await Promise.all([
    cacheSet(cacheKey, result, 6 * 60 * 60),
    cacheSet(staleCacheKey, result, 7 * 24 * 60 * 60),
  ]);
  return result;
}

function emptyLab(): PageSpeedResult['lab'] {
  const m: PageSpeedMetric = { value: null, label: null };
  return { lcp: m, inp: m, cls: m, tbt: m, fcp: m, speedIndex: m, ttfb: m };
}

export class PageSpeedUnavailableError extends Error {
  status: number;
  retryAfterSeconds?: number;
  constructor(message: string, status = 503, retryAfterSeconds?: number) {
    super(message);
    this.name = 'PageSpeedUnavailableError';
    this.status = status;
    if (retryAfterSeconds != null) this.retryAfterSeconds = retryAfterSeconds;
  }
}
