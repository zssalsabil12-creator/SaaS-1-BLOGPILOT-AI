import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { analyzeArticleMonetization } from '@/lib/monetization/analyze';
import { isGeminiConfigured } from '@/lib/gemini';
import { cacheGet, cacheSet, hashKeyParts } from '@/lib/cache';
import { getPrompt } from '@/lib/ai/prompts';
import { requestStructuredOutput } from '@/lib/ai/structured';
import type { RevenueOpportunityOutput } from '@/lib/ai/prompts/revenue-opportunity-explanation';

const querySchema = z.object({
  articleId: z.string().min(1).max(64),
});

/**
 * Words a precomputed revenue-upside range. Numbers come from the
 * deterministic monetization analysis; AI only explains. Cached 24h.
 */
export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`rev-explain:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const url = new URL(req.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid query' }, { status: 400 });
  }
  try {
    const analysis = await analyzeArticleMonetization(userId, parsed.data.articleId);
    if (!analysis) {
      return NextResponse.json({ ok: false, error: 'Article not found' }, { status: 404 });
    }
    if (!analysis.estimatedUpside) {
      return NextResponse.json({ ok: false, error: 'Not enough data for an upside estimate.' }, { status: 404 });
    }
    const basis = [
      analysis.estimatedUpsideBasis,
      `${analysis.clicks30d} affiliate clicks (30d)`,
      `Commercial intent ${analysis.health.factors.find((f) => f.name === 'Commercial intent')?.status ?? 'unknown'}`,
    ];
    if (!isGeminiConfigured()) {
      return NextResponse.json({
        ok: true,
        data: {
          upsideRange: analysis.estimatedUpside,
          basis,
          explanation: `Estimated upside ${analysis.estimatedUpside}, based on real clicks and labeled EPC assumptions. Calibrate EPC or import revenue to tighten it.`,
          aiPowered: false,
        },
      });
    }
    const cacheKey = `revenue:opp-explain:${hashKeyParts(userId, analysis.articleId, analysis.estimatedUpside)}`;
    const cached = await cacheGet<RevenueOpportunityOutput>(cacheKey);
    if (cached) {
      return NextResponse.json({ ok: true, data: { upsideRange: analysis.estimatedUpside, basis, explanation: cached.explanation, aiPowered: true } });
    }
    try {
      const prompt = getPrompt('revenue-opportunity-explanation', 'v1');
      const out = await requestStructuredOutput<RevenueOpportunityOutput>(prompt, {
        subject: analysis.title,
        upsideRange: analysis.estimatedUpside,
        basis,
      });
      await cacheSet(cacheKey, out, 24 * 3600);
      return NextResponse.json({ ok: true, data: { upsideRange: analysis.estimatedUpside, basis, explanation: out.explanation, aiPowered: true } });
    } catch {
      return NextResponse.json({
        ok: true,
        data: {
          upsideRange: analysis.estimatedUpside,
          basis,
          explanation: `Estimated upside ${analysis.estimatedUpside}, based on real clicks and labeled EPC assumptions.`,
          aiPowered: false,
        },
      });
    }
  } catch (error) {
    console.error('revenue opportunity explain error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to explain opportunity' }, { status: 500 });
  }
}
