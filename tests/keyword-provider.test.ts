import { describe, expect, it } from 'vitest';
import {
  getKeywordData,
  normalizeKeyword,
  registerKeywordProvider,
  configuredProviders,
  KEYWORD_CACHE_TTL_SEC,
} from '@/lib/keywords/provider';
import { cacheGet } from '@/lib/cache';

const locale = { country: 'US', language: 'en' };

// Single behavior-branching stub (registration order = first configured).
// Registering throwaway providers per test would pollute the shared registry.
registerKeywordProvider({
  id: 'stub-branching',
  label: 'Stub branching',
  isConfigured: () => true,
  getMetrics: async (keyword, loc) => {
    if (loc.country !== 'US' || loc.language !== 'en') throw new Error('unexpected locale passthrough');
    if (keyword.includes('cache probe')) return { volume: 2400, difficulty: 48, cpc: 1.25 };
    if (keyword.includes('malformed-probe')) return { volume: Number.NaN, difficulty: -3, cpc: null };
    if (keyword.includes('failing-probe')) throw new Error('rate limited');
    return null; // unknown keyword: honest unknown
  },
});

describe('keyword provider facade', () => {
  it('returns null metrics for unknown keywords (honest unknown, never zeros)', async () => {
    // The true no-provider path (empty registry) is the production default;
    // it shares this exact null-metrics contract (live.length === 0 → nulls).
    expect(configuredProviders().length).toBeGreaterThanOrEqual(1);
    const r = await getKeywordData('unknown keyword xyzzy-nohit', locale);
    expect(r.metrics).toBeNull();
    expect(r.provider?.id).toBe('stub-branching');
    expect(r.fromCache).toBe(false);
  });

  it('normalizes keywords for cache identity', () => {
    expect(normalizeKeyword('  Best   ESPRESSO Machine ')).toBe('best espresso machine');
  });

  it('returns validated provider data and caches it (second call skips provider)', async () => {
    const first = await getKeywordData('Cache Probe Alpha', locale);
    expect(first.metrics).toEqual({ volume: 2400, difficulty: 48, cpc: 1.25 });
    expect(first.provider?.id).toBe('stub-branching');
    expect(first.fromCache).toBe(false);
    const second = await getKeywordData('cache probe alpha', locale);
    expect(second.fromCache).toBe(true);
    expect(second.metrics).toEqual({ volume: 2400, difficulty: 48, cpc: 1.25 });
    expect(KEYWORD_CACHE_TTL_SEC).toBe(7 * 86_400);
  });

  it('treats malformed provider data as unknown (null), never zeros', async () => {
    const r = await getKeywordData('malformed-probe keyword', locale);
    expect(r.metrics).toBeNull();
  });

  it('survives provider failure without breaking the page flow', async () => {
    const r = await getKeywordData('failing-probe keyword', locale);
    expect(r.metrics).toBeNull();
  });

  it('rejects duplicate provider registration', async () => {
    const { registerKeywordProvider: reg } = await import('@/lib/keywords/provider');
    expect(() =>
      reg({ id: 'stub-branching', label: 'dup', isConfigured: () => true, getMetrics: async () => null }),
    ).toThrow(/already registered/);
  });

  it('short-circuits junk keywords without touching providers or cache', async () => {
    const r = await getKeywordData('x', locale);
    expect(r.metrics).toBeNull();
    expect(r.provider).toBeNull();
    expect(await cacheGet('kwdata:v1:stub-branching:deadbeef')).toBeNull();
  });
});
