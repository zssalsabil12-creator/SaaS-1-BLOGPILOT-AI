import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { searchSerperAutocomplete } from '@/lib/serp';

const TEST_KEY = 'test-serper-key-not-real';
let previousKey: string | undefined;

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  previousKey = process.env['SERPER_API_KEY'];
  process.env['SERPER_API_KEY'] = TEST_KEY;
});

afterEach(() => {
  if (previousKey === undefined) delete process.env['SERPER_API_KEY'];
  else process.env['SERPER_API_KEY'] = previousKey;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Serper keyword autocomplete', () => {
  it('returns deduplicated suggestions with locale and server-only authentication', async () => {
    const mock = vi.fn(async () => jsonResponse({
      suggestions: [
        { value: 'microbiology research topics' },
        { value: 'microbiology research jobs' },
        'microbiology research topics',
        { query: 'microbiology research tools' },
      ],
    }));
    vi.stubGlobal('fetch', mock);

    await expect(searchSerperAutocomplete('microbiology research', 8, {
      country: 'DZ',
      language: 'ar',
    })).resolves.toEqual([
      'microbiology research topics',
      'microbiology research jobs',
      'microbiology research tools',
    ]);

    const [requestUrl, requestInit] = mock.mock.calls[0] as unknown as [string | URL, RequestInit];
    expect(String(requestUrl)).toBe('https://google.serper.dev/autocomplete');
    expect((requestInit.headers as Record<string, string>)['X-API-KEY']).toBe(TEST_KEY);
    expect(String(requestInit.body)).toContain('"gl":"dz"');
    expect(String(requestInit.body)).toContain('"hl":"ar"');
    expect(String(requestInit.body)).not.toContain(TEST_KEY);
  });

  it('fails closed when the key is missing and reports provider HTTP errors without response bodies', async () => {
    delete process.env['SERPER_API_KEY'];
    await expect(searchSerperAutocomplete('seo tools')).rejects.toThrow(/not configured/);

    process.env['SERPER_API_KEY'] = TEST_KEY;
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ error: 'private response body' }, 401)));
    await expect(searchSerperAutocomplete('seo tools')).rejects.toThrow(/HTTP 401/);
  });

  it('returns an empty list for malformed or unsupported suggestion payloads', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ message: 'no suggestions' })));
    await expect(searchSerperAutocomplete('seo tools')).resolves.toEqual([]);
  });
});
