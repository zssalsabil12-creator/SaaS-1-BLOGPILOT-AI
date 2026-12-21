import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { dispatchArticleGenerationJob, failQueuedArticleGenerationJob } from '@/lib/ai-generation-jobs';

export async function GET(
  req: Request,
  context: { params: Promise<{ jobId: string }> },
) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }

  const { jobId } = await context.params;
  if (!jobId || jobId.length > 64) {
    return NextResponse.json({ ok: false, error: 'Invalid generation job id' }, { status: 400 });
  }

  const job = await prisma.aiGenerationJob.findFirst({
    where: { id: jobId, userId },
    select: {
      id: true,
      status: true,
      result: true,
      error: true,
      attempts: true,
      createdAt: true,
      updatedAt: true,
      completedAt: true,
    },
  });

  if (!job) {
    return NextResponse.json({ ok: false, error: 'Generation job not found' }, { status: 404 });
  }

  const ageMs = Date.now() - job.createdAt.getTime();

  // A queued job that never starts must not hold the user's credit forever.
  // The conditional state transition in the helper makes refunds exactly once.
  if (job.status === 'queued' && ageMs > 120_000) {
    await failQueuedArticleGenerationJob(job.id, userId);
  } else if (job.status === 'queued' && Date.now() - job.updatedAt.getTime() > 8_000) {
    const claim = await prisma.aiGenerationJob.updateMany({
      where: {
        id: job.id,
        userId,
        status: 'queued',
        updatedAt: job.updatedAt,
      },
      data: { updatedAt: new Date() },
    });
    if (claim.count > 0) {
      await dispatchArticleGenerationJob(job.id, req.url);
    }
  }

  // A worker terminated by the platform may leave a running job. The Netlify
  // background limit is 15 minutes; recover only after 16 minutes of silence.
  if (job.status === 'running' && Date.now() - job.updatedAt.getTime() > 16 * 60_000) {
    await dispatchArticleGenerationJob(job.id, req.url);
  }

  const current = await prisma.aiGenerationJob.findFirst({
    where: { id: job.id, userId },
    select: {
      id: true,
      status: true,
      result: true,
      error: true,
      attempts: true,
      createdAt: true,
      completedAt: true,
    },
  });
  if (!current) {
    return NextResponse.json({ ok: false, error: 'Generation job not found' }, { status: 404 });
  }

  return NextResponse.json({
    ok: true,
    job: {
      id: current.id,
      status: current.status,
      ...(current.status === 'completed' ? { article: current.result ?? '' } : {}),
      ...(current.status === 'failed' ? { error: current.error ?? 'Article generation failed. Your credit was refunded.' } : {}),
      attempts: current.attempts,
      createdAt: current.createdAt,
      completedAt: current.completedAt,
    },
  });
}
