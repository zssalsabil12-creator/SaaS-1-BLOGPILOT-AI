import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const cache = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
}));

vi.mock('@/lib/cache', () => ({
  cacheGet: cache.get,
  cacheSet: cache.set,
  hashKeyParts: (...parts: Array<string | number | undefined | null>) => parts.map(String).join(':'),
}));

import { measurePageSpeed, PageSpeedUnavailableError } from '@/lib/pagespeed';

describe('PageSpeed Insights client', () => {
  beforeEach(() => {
    cache.get.mockReset();
    cache.set.mockReset().mockResolvedValue(undefined);
    cache.get.mockResolvedValue(null);
    delete process.env.PAGESPEED_API_KEY;
    delete process.env.GOOGLE_PAGESPEED_API_KEY;
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uses a cached successful result without another Google request', async () => {
    const cached = {
      configured: true,
      url: 'https://example.org/article',
      strategy: 'mobile' as const,
      fetchedAt: '2026-12-01T00:00:00.000Z',
      scores: { performance: 91, accessibility: 99, bestPractices: 100, seo: 100 },
      lab: {
        lcp: { value: 1000, label: '1 s' },
        inp: { value: null, label: null },
        cls: { value: 0, label: '0' },
        tbt: { value: 0, label: '0 ms' },
        fcp: { value: 500, label: '0.5 s' },
        speedIndex: { value: 600, label: '0.6 s' },
        ttfb: { value: 100, label: '100 ms' },
      },
      field: { overallCategory: null, metrics: {} },
      originField: { overallCategory: null, metrics: {} },
      failingAudits: [],
    };
    cache.get.mockResolvedValue(cached);

    const result = await measurePageSpeed('https://example.org/article', 'mobile');

    expect(result).toEqual({ ...cached, configured: false, cacheStatus: 'cached' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('caches only a successful real Lighthouse response', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({
      lighthouseResult: {
        categories: {
          performance: { score: 0.9 },
          accessibility: { score: 1 },
          'best-practices': { score: 1 },
          seo: { score: 1 },
        },
        audits: {},
      },
      loadingExperience: {},
      originLoadingExperience: {},
    }), { status: 200, headers: { 'content-type': 'application/json' } }));

    const result = await measurePageSpeed('https://example.org/article', 'desktop');

    expect(result.scores.performance).toBe(90);
    expect(result.configured).toBe(false);
    expect(cache.set).toHaveBeenCalledWith(
      expect.stringContaining('pagespeed-insights:v2:'),
      expect.objectContaining({ scores: expect.objectContaining({ performance: 90 }), cacheStatus: 'live' }),
      6 * 60 * 60,
    );
    expect(cache.set).toHaveBeenCalledWith(
      expect.stringContaining('pagespeed-insights:stale:v1:'),
      expect.objectContaining({ scores: expect.objectContaining({ performance: 90 }) }),
      7 * 24 * 60 * 60,
    );
  });

  it('serves the last successful measurement with an explicit stale label after HTTP 429', async () => {
    const stale = {
      configured: true,
      url: 'https://example.org/article',
      strategy: 'mobile' as const,
      fetchedAt: '2026-12-20T12:00:00.000Z',
      scores: { performance: 91, accessibility: 99, bestPractices: 100, seo: 100 },
      lab: {
        lcp: { value: 1000, label: '1 s' },
        inp: { value: null, label: null },
        cls: { value: 0, label: '0' },
        tbt: { value: 0, label: '0 ms' },
        fcp: { value: 500, label: '0.5 s' },
        speedIndex: { value: 600, label: '0.6 s' },
        ttfb: { value: 100, label: '100 ms' },
      },
      field: { overallCategory: null, metrics: {} },
      originField: { overallCategory: null, metrics: {} },
      failingAudits: [],
    };
    cache.get.mockResolvedValueOnce(null).mockResolvedValueOnce(stale);
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({
      error: { message: 'Rate limit exceeded' },
    }), { status: 429, headers: { 'retry-after': '42' } }));

    const result = await measurePageSpeed('https://example.org/article', 'mobile');

    expect(result.cacheStatus).toBe('stale');
    expect(result.fetchedAt).toBe(stale.fetchedAt);
    expect(result.scores.performance).toBe(91);
    expect(result.cacheNotice).toContain('rate-limited');
    expect(cache.set).not.toHaveBeenCalled();
  });

  it('preserves Google retry timing when it rate limits a request', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({
      error: { message: 'Rate limit exceeded' },
    }), { status: 429, headers: { 'retry-after': '42' } }));

    await expect(measurePageSpeed('https://example.org/article', 'mobile'))
      .rejects.toMatchObject({
        name: 'PageSpeedUnavailableError',
        status: 429,
        retryAfterSeconds: 42,
      });
    expect(cache.set).not.toHaveBeenCalled();
  });
});
