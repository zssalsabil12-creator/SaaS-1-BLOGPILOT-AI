import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { semrushKeywordProvider } from '@/lib/keywords/semrush';

const locale = { country: 'US', language: 'en' };
const TEST_KEY = 'test-semrush-api-key-not-real';

function response(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

let previousKey: string | undefined;

beforeEach(() => {
  previousKey = process.env['SEMRUSH_API_KEY'];
  process.env['SEMRUSH_API_KEY'] = TEST_KEY;
});

afterEach(() => {
  if (previousKey === undefined) delete process.env['SEMRUSH_API_KEY'];
  else process.env['SEMRUSH_API_KEY'] = previousKey;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Semrush v4 keyword metrics provider', () => {
  it('stays disabled unless a server-side API key is configured', () => {
    delete process.env['SEMRUSH_API_KEY'];
    expect(semrushKeywordProvider.isConfigured()).toBe(false);
  });

  it('maps real metric fields and sends country + key in the documented format', async () => {
    const fetchMock = vi.fn(async () => response({
      meta: { success: true, status_code: 200, country: 'US' },
      data: { search_volume: '60500', keyword_difficulty: 74, cpc: '1245' },
    }));
    vi.stubGlobal('fetch', fetchMock);

    const metrics = await semrushKeywordProvider.getMetrics('seo tools', locale);
    expect(metrics).toEqual({ volume: 60500, difficulty: 74, cpc: 12.45 });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [requestUrl, requestInit] = fetchMock.mock.calls[0] as unknown as [string | URL, RequestInit];
    const url = new URL(String(requestUrl));
    expect(url.origin + url.pathname).toBe('https://api.semrush.com/apis/v4/keywords/v1/metrics');
    expect(url.searchParams.get('keyword')).toBe('seo tools');
    expect(url.searchParams.get('country')).toBe('US');
    expect(url.toString()).not.toContain(TEST_KEY);
    expect((requestInit.headers as Record<string, string>).Authorization).toBe(`Apikey ${TEST_KEY}`);
  });

  it('keeps missing metrics unknown instead of replacing them with zeros', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => response({
      meta: { success: true, status_code: 200 },
      data: { search_volume: null, keyword_difficulty: null, cpc: null },
    })));
    expect(await semrushKeywordProvider.getMetrics('unknown term', locale)).toEqual({
      volume: null, difficulty: null, cpc: null,
    });
  });

  it('does not retry failed requests or reveal provider payloads', async () => {
    const fetchMock = vi.fn(async () => response({ error: 'not authorized' }, 401));
    vi.stubGlobal('fetch', fetchMock);
    expect(await semrushKeywordProvider.getMetrics('seo tools', locale)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
