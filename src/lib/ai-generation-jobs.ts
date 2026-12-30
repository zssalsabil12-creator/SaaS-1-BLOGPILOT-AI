import prisma from '@/lib/prisma';
import { logError } from '@/lib/observability';
import { getArticleGenerationWorkerEndpoint } from '@/lib/netlify-runtime';

export async function dispatchArticleGenerationJob(
  jobId: string,
  requestUrl: string,
): Promise<boolean> {
  const secret = process.env.CRON_SECRET?.trim();
  const endpoint = getArticleGenerationWorkerEndpoint(requestUrl);
  if (!secret || !endpoint) return false;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-blogpilot-worker-secret': secret,
      },
      body: JSON.stringify({ jobId }),
      signal: AbortSignal.timeout(8_000),
    });
    return response.status === 202;
  } catch (error) {
    logError('ai-generation.dispatch-failed', error, {
      operation: 'article_generation',
      executionId: jobId,
    });
    return false;
  }
}

/** Refunds a job that never left the queue; the state transition prevents
 * concurrent pollers from returning the same credit more than once. */
export async function failQueuedArticleGenerationJob(
  jobId: string,
  userId: string,
): Promise<boolean> {
  const now = new Date();
  const message = 'The article-generation worker did not start. Your credit was refunded. Please try again.';

  return prisma.$transaction(async (tx) => {
    const changed = await tx.aiGenerationJob.updateMany({
      where: { id: jobId, userId, status: 'queued' },
      data: { status: 'failed', error: message, completedAt: now },
    });
    if (changed.count === 0) return false;

    const job = await tx.aiGenerationJob.findUnique({
      where: { id: jobId },
      select: { request: true, createdAt: true },
    });
    const request = (job?.request ?? {}) as {
      title?: string;
      query?: string;
      instructions?: string;
    };
    const user = await tx.user.update({
      where: { id: userId },
      data: { credits: { increment: 1 } },
      select: { credits: true },
    });

    await tx.creditTransaction.create({
      data: {
        userId,
        amount: 1,
        reason: 'generation_refund',
        description: 'Refund: article generation worker did not start',
        balanceAfter: user.credits,
      },
    });
    await tx.aiUsage.create({
      data: {
        userId,
        operation: 'article_generation',
        requestedChars: (request.title?.length || 0) + (request.query?.length || 0) + (request.instructions?.length || 0),
        success: false,
        creditsCharged: 0,
        durationMs: job ? now.getTime() - job.createdAt.getTime() : 0,
        errorCode: 'AIJobDispatchTimeout',
      },
    });
    return true;
  });
}
