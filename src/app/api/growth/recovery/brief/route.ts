import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { buildRecoveryBrief } from '@/lib/recovery/brief';
import { isGeminiConfigured } from '@/lib/gemini';
import { cacheGet, cacheSet, hashKeyParts } from '@/lib/cache';
import { getPrompt } from '@/lib/ai/prompts';
import { requestStructuredOutput } from '@/lib/ai/structured';
import type { RecoveryBriefOutput } from '@/lib/ai/prompts/content-recovery-brief';

const querySchema = z.object({
  articleId: z.string().min(1).max(64),
  explain: z.enum(['0', '1']).optional().default('0'),
});

/**
 * Deterministic recovery brief (evidence vs recommendations split).
 * explain=1 adds cached AI framing that restates the brief — never new data.
 */
export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`recovery-brief:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const url = new URL(req.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid query' }, { status: 400 });
  }
  try {
    const brief = await buildRecoveryBrief(userId, parsed.data.articleId);
    if (!brief) {
      return NextResponse.json({ ok: false, error: 'Article not found' }, { status: 404 });
    }
    if (parsed.data.explain !== '1') {
      return NextResponse.json({ ok: true, data: { brief, framing: null } });
    }
    const cacheKey = `recovery:framing:${hashKeyParts(userId, brief.articleId, brief.baseline.measuredAt.slice(0, 10))}`;
    const cached = await cacheGet<RecoveryBriefOutput>(cacheKey);
    if (cached) {
      return NextResponse.json({ ok: true, data: { brief, framing: { ...cached, aiPowered: true } } });
    }
    if (!isGeminiConfigured()) {
      return NextResponse.json({ ok: true, data: { brief, framing: { whyNow: 'Recovery recommended from measured decline — see evidence below.', emphasis: brief.recommendations[0]?.title ?? 'Review the evidence.', aiPowered: false } } });
    }
    try {
      const prompt = getPrompt('content-recovery-brief', 'v1');
      const framing = await requestStructuredOutput<RecoveryBriefOutput>(prompt, {
        articleTitle: brief.title,
        evidence: brief.evidence.map((e) => `${e.label}: ${e.before} → ${e.after}${e.change ? ` (${e.change})` : ''}`),
        changes: brief.recommendations.map((r) => r.title),
        priority: brief.priority,
      });
      await cacheSet(cacheKey, framing, 24 * 3600);
      return NextResponse.json({ ok: true, data: { brief, framing: { ...framing, aiPowered: true } } });
    } catch {
      return NextResponse.json({ ok: true, data: { brief, framing: { whyNow: 'Recovery recommended from measured decline — see evidence below.', emphasis: brief.recommendations[0]?.title ?? 'Review the evidence.', aiPowered: false } } });
    }
  } catch (error) {
    console.error('recovery brief error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to build recovery brief' }, { status: 500 });
  }
}
