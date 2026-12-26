import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET as getIndexNowKey } from '@/app/indexnow-key.txt/route';
import { DEFAULT_INDEXNOW_KEY } from '@/lib/indexnow';
import { POST as submitIndexNow } from '@/app/api/indexnow/submit/route';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('IndexNow verification key route', () => {
  it('returns the configured key as plain text with noindex headers', async () => {
    vi.stubEnv('INDEXNOW_KEY', 'ab12cd34-ef56');
    const response = await getIndexNowKey();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/plain');
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(await response.text()).toBe('ab12cd34-ef56');
  });

  it('serves the built-in public verification key when the environment override is empty', async () => {
    vi.stubEnv('INDEXNOW_KEY', '');
    const response = await getIndexNowKey();

    expect(response.status).toBe(200);
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(await response.text()).toBe(DEFAULT_INDEXNOW_KEY);
  });

  it('does not expose an invalid key', async () => {
    vi.stubEnv('INDEXNOW_KEY', 'invalid_key');
    const response = await getIndexNowKey();

    expect(response.status).toBe(404);
    expect(await response.text()).toBe('Not Found');
  });
});

describe('IndexNow submission route', () => {
  it('rejects requests without the server-to-server bearer secret', async () => {
    vi.stubEnv('CRON_SECRET', 'a-valid-cron-secret-123');
    vi.stubEnv('INDEXNOW_KEY', 'ab12cd34-ef56');
    const request = new Request('https://example.com/api/indexnow/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ urls: ['https://example.com/'] }),
    });

    const response = await submitIndexNow(request);
    expect(response.status).toBe(403);
  });

  it('submits only deduplicated canonical same-host public URLs', async () => {
    vi.stubEnv('CRON_SECRET', 'a-valid-cron-secret-123');
    vi.stubEnv('INDEXNOW_KEY', 'ab12cd34-ef56');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://example.com');
    vi.stubEnv('APP_URL', '');

    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const request = new Request('https://example.com/api/indexnow/submit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer a-valid-cron-secret-123',
      },
      body: JSON.stringify({
        urls: [
          'https://example.com/',
          'https://example.com/free-tools/seo-page-audit',
          'https://example.com/free-tools/seo-page-audit',
          'https://outside.example/should-not-submit',
          'https://example.com/api/health',
        ],
      }),
    });

    const response = await submitIndexNow(request);
    const payload = await response.json();
    expect(response.status).toBe(200);
    expect(payload.data.submitted).toBe(2);
    expect(payload.data.rejected).toBe(2);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [endpoint, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(endpoint).toBe('https://api.indexnow.org/indexnow');
    const sent = JSON.parse(String(init.body));
    expect(sent.host).toBe('example.com');
    expect(sent.key).toBe('ab12cd34-ef56');
    expect(sent.keyLocation).toBe('https://example.com/indexnow-key.txt');
    expect(sent.urlList).toEqual([
      'https://example.com/',
      'https://example.com/free-tools/seo-page-audit',
    ]);
  });

  it('can submit the current public sitemap in one request', async () => {
    vi.stubEnv('CRON_SECRET', 'a-valid-cron-secret-123');
    vi.stubEnv('INDEXNOW_KEY', 'ab12cd34-ef56');
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://example.com');
    vi.stubEnv('APP_URL', '');

    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const request = new Request('https://example.com/api/indexnow/submit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer a-valid-cron-secret-123',
      },
      body: JSON.stringify({ source: 'sitemap' }),
    });

    const response = await submitIndexNow(request);
    const payload = await response.json();
    expect(response.status).toBe(200);
    expect(payload.data.submitted).toBeGreaterThan(20);
    expect(payload.data.rejected).toBe(0);

    const sent = JSON.parse(String((fetchMock.mock.calls[0] as [string, RequestInit])[1].body));
    expect(sent.key).toBe(DEFAULT_INDEXNOW_KEY);
    expect(sent.urlList.every((url: string) => url.startsWith('https://example.com/'))).toBe(true);
    expect(sent.urlList.some((url: string) => /\/api\/|\/dashboard|\/admin|\/login|\/signup/.test(url))).toBe(false);
  });
});
