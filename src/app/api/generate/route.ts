import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { generateArticleChunked } from '@/lib/article-generator';
import { getCurrentUserId } from '@/lib/auth';
import { consumeCredits, grantCreditsAtomic, InsufficientCreditsError } from '@/lib/credits';
import { checkRateLimit, RATE_LIMITS, getClientIp } from '@/lib/rate-limit';
import { apiError } from '@/lib/api-error';
import { checkBodySize, checkTextLength } from '@/lib/input-limits';
import { logError } from '@/lib/observability';
import { dispatchArticleGenerationJob } from '@/lib/ai-generation-jobs';
import { isArticleGenerationWorkerDispatchConfigured, requiresBackgroundArticleGeneration } from '@/lib/netlify-runtime';

const bodySchema = z.object({
  title: z.string().min(5).max(250),
  query: z.string().min(3).max(250),
  analysis: z.any().optional(),
  instructions: z.string().min(10).max(5000).optional(),
  language: z.string().max(8).optional(),
  intent: z.enum(['informational', 'commercial', 'transactional']).optional(),
  tone: z.enum(['professional', 'casual', 'persuasive', 'technical', 'conversational']).optional(),
  length: z.enum(['short', 'medium', 'long']).optional(),
  brandVoice: z
    .object({
      name: z.string().max(80).optional(),
      description: z.string().max(1000).optional(),
      audience: z.string().max(500).optional(),
      dos: z.array(z.string().max(200)).max(10).optional(),
      donts: z.array(z.string().max(200)).max(10).optional(),
      bannedWords: z.array(z.string().max(50)).max(30).optional(),
    })
    .nullable()
    .optional(),
});

// Best-effort usage ledger write — never blocks or fails the request.
function recordAiUsage(
  userId: string,
  data: {
    operation: string;
    model?: string;
    requestedChars?: number;
    outputChars?: number;
    success: boolean;
    creditsCharged: number;
    durationMs: number;
    errorCode?: string;
  },
) {
  return prisma.aiUsage.create({
    data: {
      userId,
      operation: data.operation,
      model: data.model ?? null,
      requestedChars: data.requestedChars ?? null,
      outputChars: data.outputChars ?? null,
      success: data.success,
      creditsCharged: data.creditsCharged,
      durationMs: data.durationMs,
      errorCode: data.errorCode ?? null,
    },
  }).catch((e) => console.error('[generate] Failed to record AI usage:', e));
}

export async function POST(req: Request) {
  const bodySizeCheck = await checkBodySize(req, 2_097_152);
  if (!bodySizeCheck.ok) {
    return NextResponse.json({ ok: false, error: bodySizeCheck.error }, { status: 413 });
  }

  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }

  const ip = getClientIp(req);
  const rl = await checkRateLimit(`generate:${userId}:${ip}`, RATE_LIMITS.generate);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Too many requests. Please wait before generating again.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } },
    );
  }

  let body: any;
  try {
    body = await req.json();
  } catch (err) {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parse = bodySchema.safeParse(body);
  if (!parse.success) {
    return NextResponse.json({ error: 'Invalid input', details: parse.error.flatten() }, { status: 400 });
  }

  const titleSizeCheck = checkTextLength(parse.data.title, 500);
  if (!titleSizeCheck.ok) {
    return NextResponse.json({ ok: false, error: titleSizeCheck.error }, { status: 413 });
  }

  // Production uses the authenticated Netlify Background Function for
  // multi-step article generation. Cloudflare/other hosts must configure
  // ARTICLE_WORKER_URL to that existing function before a credit is reserved.
  const useBackgroundWorker = requiresBackgroundArticleGeneration();
  if (useBackgroundWorker && !isArticleGenerationWorkerDispatchConfigured()) {
    return NextResponse.json({
      ok: false,
      error: 'Article generation is not configured on this server yet. Set CRON_SECRET and, outside Netlify, ARTICLE_WORKER_URL. No credits were charged.',
      code: 'article_worker_not_configured',
    }, { status: 503 });
  }

  let creditReserved = false;
  let failureUsageRecorded = false;
  const requestedChars =
    parse.data.title.length +
    parse.data.query.length +
    (parse.data.instructions?.length || 0);
  let generationStartedAt = Date.now();

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, credits: true, freeCreditsUsed: true, subscription: { select: { plan: true } } },
    });
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }
    if (user.credits <= 0) {
      return NextResponse.json({
        error: 'You have no credits left. Upgrade your plan to keep generating articles.',
        code: 'insufficient_credits',
      }, { status: 402 });
    }

    // Reserve the credit BEFORE any AI call. The conditional decrement is
    // atomic (`credits >= 1` is part of the UPDATE WHERE), so two concurrent
    // requests can never spend the same last credit and the balance can never
    // go negative.
    const isFreePlan = (user.subscription?.plan || 'free') === 'free';
    await consumeCredits(userId, 1, 'generation', {
      description: 'Article generated',
      freeUse: isFreePlan,
    });
    creditReserved = true;
    generationStartedAt = Date.now();

    // Production uses the Netlify Background Function because article writing
    // requires one outline call plus several sequential section calls. On
    // Cloudflare, ARTICLE_WORKER_URL points to that existing Netlify function.
    if (useBackgroundWorker) {
      const generationRequest = {
        query: parse.data.query,
        title: parse.data.title,
        instructions: parse.data.instructions,
        analysis: parse.data.analysis ?? null,
        language: parse.data.language,
        intent: parse.data.intent,
        tone: parse.data.tone,
        length: parse.data.length,
        brandVoice: parse.data.brandVoice ?? undefined,
      };
      const serializedRequest = JSON.stringify(generationRequest);
      if (Buffer.byteLength(serializedRequest, 'utf8') > 200_000) {
        await grantCreditsAtomic(userId, 1, 'generation_refund', 'Refund: article request exceeded background payload limit');
        creditReserved = false;
        await recordAiUsage(userId, {
          operation: 'article_generation',
          requestedChars,
          success: false,
          creditsCharged: 0,
          durationMs: Date.now() - generationStartedAt,
          errorCode: 'AIRequestTooLarge',
        });
        failureUsageRecorded = true;
        return NextResponse.json(
          { ok: false, error: 'The article brief is too large. Please shorten it and try again.' },
          { status: 413 },
        );
      }

      const job = await prisma.aiGenerationJob.create({
        data: {
          userId,
          request: JSON.parse(serializedRequest),
        },
      });
      // The durable job now owns this reservation. Its worker or queue-timeout
      // recovery path is solely responsible for keeping or refunding the credit.
      creditReserved = false;

      const dispatched = await dispatchArticleGenerationJob(job.id, req.url);
      if (!dispatched) {
        logError('generate.queue-dispatch-pending', new Error('Background invocation was not acknowledged; the status endpoint will retry.'), {
          route: '/api/generate',
          operation: 'article_generation',
          userId,
          executionId: job.id,
        });
      }

      return NextResponse.json(
        { ok: true, jobId: job.id, status: 'queued' },
        { status: 202 },
      );
    }

    const startedAt = Date.now();
    let article;
    try {
      article = await generateArticleChunked({
        query: parse.data.query,
        title: parse.data.title,
        userId,
        usageSource: 'app',
        instructions: parse.data.instructions,
        analysis: parse.data.analysis ?? null,
        language: parse.data.language,
        intent: parse.data.intent,
        tone: parse.data.tone,
        length: parse.data.length,
        brandVoice: parse.data.brandVoice ?? undefined,
      });
    } catch (genErr) {
      // The outer catch performs the single idempotency-safe reservation refund.
      logError('generate.failed', genErr, {
        route: '/api/generate',
        operation: 'article_generation',
        userId,
        category: genErr instanceof Error ? genErr.name : 'unknown',
      });
      throw genErr;
    }

    // The completed article is billable; the reservation is now final.
    creditReserved = false;
    await recordAiUsage(userId, {
      operation: 'article_generation',
      model: article.model,
      requestedChars: parse.data.title.length + parse.data.query.length + (parse.data.instructions?.length || 0),
      outputChars: article.markdown.length,
      success: true,
      creditsCharged: 1,
      durationMs: Date.now() - startedAt,
    });

    return NextResponse.json({
      ok: true,
      article: article.markdown,
      meta: {
        sections: article.sections.length,
        truncated: article.truncated,
        ...(article.truncated ? { warning: 'One or more sections could not be completed within the AI output budget.' } : {}),
      },
    });
  } catch (err) {
    const shouldRecordFailure = creditReserved && !failureUsageRecorded;
    if (creditReserved) {
      try {
        await grantCreditsAtomic(userId, 1, 'generation_refund', 'Refund: article generation request failed');
        creditReserved = false;
      } catch (refundError) {
        logError('generate.reservation-refund-failed', refundError, {
          route: '/api/generate',
          operation: 'article_generation',
          userId,
        });
      }
    }

    if (shouldRecordFailure) {
      await recordAiUsage(userId, {
        operation: 'article_generation',
        requestedChars,
        success: false,
        creditsCharged: creditReserved ? 1 : 0,
        durationMs: Date.now() - generationStartedAt,
        errorCode: err instanceof Error ? err.name : 'unknown',
      });
    }

    if (err instanceof InsufficientCreditsError) {
      return NextResponse.json({
        error: 'You have no credits left. Upgrade your plan to keep generating articles.',
        code: 'insufficient_credits',
      }, { status: 402 });
    }
    return apiError('generate', err);
  }
}
