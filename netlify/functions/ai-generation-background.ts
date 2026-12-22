import crypto from 'node:crypto';
import prisma from '../../src/lib/prisma';
import { generateArticleChunked, type GenerateArticleParams } from '../../src/lib/article-generator';
import { AIUnavailableError } from '../../src/lib/ai/errors';
import { logError } from '../../src/lib/observability';

export const config = { background: true };

function validWorkerSecret(received: string | null): boolean {
  const expected = process.env.CRON_SECRET?.trim() || '';
  if (!expected || !received) return false;
  const left = Buffer.from(received);
  const right = Buffer.from(expected);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function safeErrorMessage(error: unknown): string {
  if (error instanceof AIUnavailableError) return error.getUserMessage();
  return 'Article generation failed. Your credit was refunded. Please try again.';
}

async function finishFailedJob(
  jobId: string,
  userId: string,
  startedAt: number,
  error: unknown,
  request: GenerateArticleParams,
): Promise<void> {
  const now = new Date();
  const errorCode = error instanceof Error ? error.name : 'unknown';
  const userMessage = safeErrorMessage(error);
  const requestedChars =
    (request.title?.length || 0) +
    (request.query?.length || 0) +
    (request.instructions?.length || 0);

  await prisma.$transaction(async (tx) => {
    const changed = await tx.aiGenerationJob.updateMany({
      where: { id: jobId, userId, status: 'running' },
      data: { status: 'failed', error: userMessage, completedAt: now },
    });
    if (changed.count === 0) return;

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
        description: 'Refund: article generation failed',
        balanceAfter: user.credits,
      },
    });
    await tx.aiUsage.create({
      data: {
        userId,
        operation: 'article_generation',
        requestedChars,
        success: false,
        creditsCharged: 0,
        durationMs: Date.now() - startedAt,
        errorCode,
      },
    });
  });
}

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  if (!validWorkerSecret(request.headers.get('x-blogpilot-worker-secret'))) {
    return new Response('Unauthorized', { status: 401 });
  }

  let payload: { jobId?: unknown };
  try {
    payload = await request.json();
  } catch {
    return new Response('Invalid JSON', { status: 400 });
  }
  const jobId = typeof payload.jobId === 'string' ? payload.jobId : '';
  if (!jobId || jobId.length > 64) return new Response('Invalid job id', { status: 400 });

  const job = await prisma.aiGenerationJob.findUnique({ where: { id: jobId } });
  if (!job || job.status === 'completed' || job.status === 'failed') {
    return new Response(null, { status: 200 });
  }

  const staleBefore = new Date(Date.now() - 60_000);
  const claim = await prisma.aiGenerationJob.updateMany({
    where: {
      id: jobId,
      OR: [
        { status: 'queued' },
        { status: 'running', updatedAt: { lt: staleBefore } },
      ],
    },
    data: {
      status: 'running',
      attempts: { increment: 1 },
      startedAt: new Date(),
    },
  });
  if (claim.count === 0) return new Response(null, { status: 200 });

  const claimed = await prisma.aiGenerationJob.findUnique({ where: { id: jobId } });
  if (!claimed) return new Response(null, { status: 200 });

  const startedAt = Date.now();
  const params = {
    ...(claimed.request as unknown as Omit<GenerateArticleParams, 'userId' | 'usageSource'>),
    userId: claimed.userId,
    usageSource: 'background' as const,
  };
  const requestedChars =
    (params.title?.length || 0) +
    (params.query?.length || 0) +
    (params.instructions?.length || 0);

  if (claimed.attempts > 2) {
    try {
      await finishFailedJob(
        jobId,
        claimed.userId,
        startedAt,
        new Error('Background generation exceeded its retry limit'),
        params,
      );
      return new Response(null, { status: 200 });
    } catch (error) {
      logError('ai-generation.retry-exhausted-refund-failed', error, {
        operation: 'article_generation',
        userId: claimed.userId,
      });
      return new Response('Unable to finalize failed generation', { status: 500 });
    }
  }

  try {
    const article = await generateArticleChunked(params);
    const now = new Date();

    await prisma.$transaction(async (tx) => {
      const changed = await tx.aiGenerationJob.updateMany({
        where: { id: jobId, userId: claimed.userId, status: 'running' },
        data: {
          status: 'completed',
          result: article.markdown,
          model: article.model ?? null,
          error: null,
          completedAt: now,
        },
      });
      if (changed.count === 0) return;

      await tx.aiUsage.create({
        data: {
          userId: claimed.userId,
          operation: 'article_generation',
          model: article.model ?? null,
          requestedChars,
          outputChars: article.markdown.length,
          success: true,
          creditsCharged: 1,
          durationMs: Date.now() - startedAt,
        },
      });
    });
    return new Response(null, { status: 200 });
  } catch (error) {
    logError('ai-generation.background-failed', error, {
      operation: 'article_generation',
      userId: claimed.userId,
      category: error instanceof Error ? error.name : 'unknown',
    });
    try {
      await finishFailedJob(jobId, claimed.userId, startedAt, error, params);
      return new Response(null, { status: 200 });
    } catch (finalizeError) {
      logError('ai-generation.failure-finalization-failed', finalizeError, {
        operation: 'article_generation',
        userId: claimed.userId,
      });
      return new Response('Unable to finalize article generation', { status: 500 });
    }
  }
}
