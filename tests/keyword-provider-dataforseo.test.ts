/**
 * DataForSEO adapter tests — Blocker 1 closure evidence (Phase 3).
 *
 * Covers: valid response (A), malformed (B), timeout (C), rate limit (D),
 * auth failure (E), empty response (F), provider outage (G), duplicate
 * request/caching (H), retry (I), concurrent requests (J), plus
 * configuration gating and secret hygiene.
 *
 * All network I/O is mocked. No test asserts on real credentials.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  dataForSeoKeywordProvider,
  getDataForSeoStatus,
} from '@/lib/keywords/dataforseo';
import { configuredProviders, getKeywordData } from '@/lib/keywords/provider';

const locale = { country: 'US', language: 'en' };
const LOGIN = 'test-login@example.com';
const PASSWORD = 'test-password-0123456789';

const VALID_ENVELOPE = {
  version: '0.1.20231117',
  status_code: 20000,
  status_message: 'Ok.',
  tasks_count: 1,
  tasks_error: 0,
  tasks: [
    {
      id: 'task-1',
      status_code: 20000,
      status_message: 'Ok.',
      result_count: 1,
      result: [
        {
          keyword: 'best espresso machine',
          location_code: 2840,
          language_code: 'en',
          competition: 'HIGH',
          competition_index: 100,
          search_volume: 2900,
          cpc: 7.95,
        },
      ],
    },
  ],
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function mockFetch(impl: (url: string | URL | Request, init?: RequestInit) => unknown): void {
  vi.stubGlobal('fetch', vi.fn(impl));
}

function fetchMock(): { calls: Array<{ url: unknown; init?: RequestInit }> } {
  const calls: Array<{ url: unknown; init?: RequestInit }> = [];
  mockFetch((url, init) => {
    calls.push({ url, init });
    return Promise.resolve(jsonResponse(VALID_ENVELOPE));
  });
  return { calls };
}

let savedLogin: string | undefined;
let savedPassword: string | undefined;

beforeEach(() => {
  savedLogin = process.env['DATAFORSEO_LOGIN'];
  savedPassword = process.env['DATAFORSEO_PASSWORD'];
  process.env['DATAFORSEO_LOGIN'] = LOGIN;
  process.env['DATAFORSEO_PASSWORD'] = PASSWORD;
});

afterEach(() => {
  if (savedLogin === undefined) delete process.env['DATAFORSEO_LOGIN'];
  else process.env['DATAFORSEO_LOGIN'] = savedLogin;
  if (savedPassword === undefined) delete process.env['DATAFORSEO_PASSWORD'];
  else process.env['DATAFORSEO_PASSWORD'] = savedPassword;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('dataforseo configuration gating', () => {
  it('is unconfigured without credentials (facade degrades honestly)', async () => {
    delete process.env['DATAFORSEO_LOGIN'];
    delete process.env['DATAFORSEO_PASSWORD'];
    expect(dataForSeoKeywordProvider.isConfigured()).toBe(false);
    expect(await dataForSeoKeywordProvider.getMetrics('best espresso machine', locale)).toBeNull();
  });

  it('rejects short/blank credentials as unconfigured', () => {
    process.env['DATAFORSEO_LOGIN'] = 'ab';
    process.env['DATAFORSEO_PASSWORD'] = 'short';
    expect(dataForSeoKeywordProvider.isConfigured()).toBe(false);
  });

  it('registers in the facade provider list only when configured', () => {
    expect(configuredProviders().some((p) => p.id === 'dataforseo')).toBe(true);
    delete process.env['DATAFORSEO_LOGIN'];
    expect(configuredProviders().some((p) => p.id === 'dataforseo')).toBe(false);
  });
});

describe('dataforseo request contract', () => {
  it('A. maps a valid response to volume/difficulty/cpc', async () => {
    const { calls } = fetchMock();
    const m = await dataForSeoKeywordProvider.getMetrics('Best Espresso Machine', locale);
    expect(m).toEqual({ volume: 2900, difficulty: 100, cpc: 7.95 });
    expect(calls).toHaveLength(1);
    expect(String(calls[0]!.url)).toBe(
      'https://api.dataforseo.com/v3/keywords_data/google_ads/search_volume/live',
    );
    const init = calls[0]!.init!;
    expect(init.method).toBe('POST');
    const headers = init.headers as Record<string, string>;
    const expectedAuth = `Basic ${Buffer.from(`${LOGIN}:${PASSWORD}`, 'utf8').toString('base64')}`;
    expect(headers['Authorization']).toBe(expectedAuth);
    const body = JSON.parse(String(init.body));
    expect(body[0].keywords).toEqual(['best espresso machine']);
    expect(body[0].location_code).toBe(2840);
    // Secret hygiene: credentials travel in the header only, never the URL/body.
    expect(String(calls[0]!.url)).not.toContain(PASSWORD);
    expect(String(init.body)).not.toContain(PASSWORD);
  });

  it('maps nullable fields to null (never zeros)', async () => {
    mockFetch(() =>
      Promise.resolve(
        jsonResponse({
          status_code: 20000,
          tasks: [
            {
              status_code: 20000,
              result: [{ keyword: 'obscure xyzzy keyword', search_volume: null }],
            },
          ],
        }),
      ),
    );
    expect(await dataForSeoKeywordProvider.getMetrics('obscure xyzzy keyword', locale)).toEqual({
      volume: null,
      difficulty: null,
      cpc: null,
    });
  });

  it('B. returns null on malformed payloads', async () => {
    for (const bad of [
      { totally: 'unrelated' },
      { status_code: 20000, tasks: [{ status_code: 20000, result: [{ keyword: 42 }] }] },
      { status_code: 20000, tasks: 'nope' },
      { status_code: 20000 },
    ]) {
      mockFetch(() => Promise.resolve(jsonResponse(bad)));
      expect(await dataForSeoKeywordProvider.getMetrics('malformed probe kw', locale)).toBeNull();
    }
  });

  it('C. returns null on timeout after one retry', async () => {
    let calls = 0;
    mockFetch(() => {
      calls += 1;
      return Promise.reject(new DOMException('The operation was aborted', 'TimeoutError'));
    });
    expect(await dataForSeoKeywordProvider.getMetrics('timeout probe kw', locale)).toBeNull();
    expect(calls).toBe(2); // initial + single retry
    expect(getDataForSeoStatus().lastErrorKind).toBe('timeout');
  });

  it('D. returns null on 429 without retrying', async () => {
    let calls = 0;
    mockFetch(() => {
      calls += 1;
      return Promise.resolve(new Response('rate limited', { status: 429 }));
    });
    expect(await dataForSeoKeywordProvider.getMetrics('rate limit probe kw', locale)).toBeNull();
    expect(calls).toBe(1);
    expect(getDataForSeoStatus().lastErrorKind).toBe('rate_limited');
  });

  it('E. returns null on 401 without retrying', async () => {
    let calls = 0;
    mockFetch(() => {
      calls += 1;
      return Promise.resolve(new Response('unauthorized', { status: 401 }));
    });
    expect(await dataForSeoKeywordProvider.getMetrics('auth probe kw', locale)).toBeNull();
    expect(calls).toBe(1);
    expect(getDataForSeoStatus().lastErrorKind).toBe('auth');
  });

  it('F. returns null on empty result sets', async () => {
    for (const result of [[], null]) {
      mockFetch(() =>
        Promise.resolve(jsonResponse({ status_code: 20000, tasks: [{ status_code: 20000, result }] })),
      );
      expect(await dataForSeoKeywordProvider.getMetrics('empty probe kw', locale)).toBeNull();
    }
  });

  it('returns null on task-level errors', async () => {
    mockFetch(() =>
      Promise.resolve(
        jsonResponse({
          status_code: 20000,
          tasks: [{ status_code: 40200, status_message: 'Not enough funds', result: null }],
        }),
      ),
    );
    expect(await dataForSeoKeywordProvider.getMetrics('task error probe kw', locale)).toBeNull();
    expect(getDataForSeoStatus().lastErrorKind).toBe('task_error');
  });

  it('G. returns null on provider outage after one retry', async () => {
    let calls = 0;
    mockFetch(() => {
      calls += 1;
      return Promise.reject(new TypeError('fetch failed'));
    });
    expect(await dataForSeoKeywordProvider.getMetrics('outage probe kw', locale)).toBeNull();
    expect(calls).toBe(2);
    expect(getDataForSeoStatus().lastErrorKind).toBe('network');
  });

  it('I. retries once on 5xx then succeeds', async () => {
    let calls = 0;
    mockFetch(() => {
      calls += 1;
      if (calls === 1) return Promise.resolve(new Response('bad gateway', { status: 502 }));
      return Promise.resolve(jsonResponse(VALID_ENVELOPE));
    });
    const m = await dataForSeoKeywordProvider.getMetrics('best espresso machine', locale);
    expect(m).toEqual({ volume: 2900, difficulty: 100, cpc: 7.95 });
    expect(calls).toBe(2);
  });

  it('J. serves concurrent requests without corruption', async () => {
    mockFetch(
      () =>
        new Promise((resolve) => setTimeout(() => resolve(jsonResponse(VALID_ENVELOPE)), 5)),
    );
    const results = await Promise.all(
      Array.from({ length: 5 }, () => dataForSeoKeywordProvider.getMetrics('best espresso machine', locale)),
    );
    for (const m of results) {
      expect(m).toEqual({ volume: 2900, difficulty: 100, cpc: 7.95 });
    }
  });

  it('records per-instance status for the admin endpoint', async () => {
    fetchMock();
    await dataForSeoKeywordProvider.getMetrics('best espresso machine', locale);
    const st = getDataForSeoStatus();
    expect(typeof st.lastOkAt === 'string' && st.lastOkAt.length > 0).toBe(true);
  });
});

describe('dataforseo facade integration', () => {
  it('H. caches duplicate requests (second call skips the provider)', async () => {
    let calls = 0;
    mockFetch(() => {
      calls += 1;
      return Promise.resolve(
        jsonResponse({
          status_code: 20000,
          tasks: [
            {
              status_code: 20000,
              result: [{ keyword: 'cache probe kw h-dataforseo', search_volume: 1300, competition_index: 22, cpc: 0.9 }],
            },
          ],
        }),
      );
    });
    const first = await getKeywordData('Cache Probe KW H-DataForSEO', locale);
    expect(first.metrics).toEqual({ volume: 1300, difficulty: 22, cpc: 0.9 });
    expect(first.fromCache).toBe(false);
    expect(first.provider?.id).toBe('dataforseo');
    const second = await getKeywordData('cache probe kw h-dataforseo', locale);
    expect(second.fromCache).toBe(true);
    expect(second.metrics).toEqual({ volume: 1300, difficulty: 22, cpc: 0.9 });
    expect(calls).toBe(1);
  });
});
