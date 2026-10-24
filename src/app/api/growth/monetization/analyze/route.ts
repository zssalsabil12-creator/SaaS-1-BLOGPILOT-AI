import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { analyzeArticleMonetization } from '@/lib/monetization/analyze';
import { summarizeHealth } from '@/lib/monetization/assist';

const querySchema = z.object({
  articleId: z.string().min(1).max(64),
  country: z.string().regex(/^[A-Za-z]{2}$/).optional().default('US'),
  // explain=1 requests the optional AI wording layer (cached 24h).
  // Without it the response is fully deterministic and costs nothing.
  explain: z.enum(['0', '1']).optional().default('0'),
});

/**
 * Per-article monetization analysis: health, matches, placements, CTA,
 * density, revenue context. Deterministic by default; explain=1 adds
 * cached AI wording that never alters scores or money.
 */
export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`mon-analyze:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const url = new URL(req.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid query' }, { status: 400 });
  }
  try {
    const analysis = await analyzeArticleMonetization(
      userId,
      parsed.data.articleId,
      parsed.data.country.toUpperCase(),
    );
    if (!analysis) {
      return NextResponse.json({ ok: false, error: 'Article not found' }, { status: 404 });
    }
    if (parsed.data.explain !== '1') {
      return NextResponse.json({ ok: true, data: { analysis, aiSummary: null } });
    }
    const ai = await summarizeHealth({
      articleId: analysis.articleId,
      articleTitle: analysis.title,
      score: analysis.health.score,
      strong: analysis.health.strong,
      needsAttention: analysis.health.needsAttention,
    });
    return NextResponse.json({ ok: true, data: { analysis, aiSummary: { ...ai.data, aiPowered: ai.aiPowered } } });
  } catch (error) {
    console.error('monetization analyze error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to analyze monetization' }, { status: 500 });
  }
}
