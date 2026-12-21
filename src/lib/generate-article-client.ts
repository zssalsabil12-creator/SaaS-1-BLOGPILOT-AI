/**
 * Starts an article-generation job and waits for its result.
 * Production uses a Netlify Background Function; local development may still
 * return the completed article synchronously.
 */
export async function generateArticleWithPolling(
  request: Record<string, unknown>,
  options: { pollIntervalMs?: number; timeoutMs?: number } = {},
): Promise<string> {
  const pollIntervalMs = options.pollIntervalMs ?? 2500;
  const timeoutMs = options.timeoutMs ?? 18 * 60 * 1000;

  const start = await fetch('/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });

  const startPayload = await start.json().catch(() => null);
  if (!start.ok && start.status !== 202) {
    throw new Error(startPayload?.error || 'Article generation failed.');
  }

  const immediateArticle =
    typeof startPayload?.article === 'string'
      ? startPayload.article
      : typeof startPayload?.data?.article === 'string'
        ? startPayload.data.article
        : null;
  if (immediateArticle !== null) return immediateArticle;

  const jobId = typeof startPayload?.jobId === 'string' ? startPayload.jobId : null;
  if (!jobId) throw new Error('The generation job could not be started.');

  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));

    const response = await fetch(`/api/generate/${encodeURIComponent(jobId)}`, {
      method: 'GET',
      cache: 'no-store',
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.ok) {
      throw new Error(payload?.error || 'Unable to check article-generation status.');
    }

    const status = payload.job?.status;
    if (status === 'completed' && typeof payload.job.article === 'string') {
      return payload.job.article;
    }
    if (status === 'failed') {
      throw new Error(payload.job.error || 'Article generation failed. Your credit was refunded.');
    }
  }

  throw new Error('Article generation is taking longer than expected. Refresh the page to check again.');
}
