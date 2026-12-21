import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateArticleWithPolling } from '@/lib/generate-article-client';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('generateArticleWithPolling', () => {
  it('supports the synchronous local-development response', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, article: '# Local article' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(generateArticleWithPolling({ title: 'A test article' })).resolves.toBe('# Local article');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('polls a queued job until the background worker completes', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, jobId: 'job-123', status: 'queued' }), {
          status: 202,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, job: { id: 'job-123', status: 'running' } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, job: { id: 'job-123', status: 'completed', article: '# Completed article' } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(generateArticleWithPolling({ title: 'A test article' }, { pollIntervalMs: 0 }))
      .resolves.toBe('# Completed article');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1][0]).toBe('/api/generate/job-123');
  });

  it('surfaces the background worker error without returning an empty article', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, jobId: 'job-456' }), { status: 202 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({
          ok: true,
          job: { id: 'job-456', status: 'failed', error: 'AI service is temporarily busy.' },
        }), { status: 200 }),
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(generateArticleWithPolling({ title: 'A test article' }, { pollIntervalMs: 0 }))
      .rejects.toThrow('AI service is temporarily busy.');
  });
});
