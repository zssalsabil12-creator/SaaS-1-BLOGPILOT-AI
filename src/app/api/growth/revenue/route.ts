import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { buildRevenueAnalytics } from '@/lib/growth/revenue-analytics';
import { getRevenueOverview, getReconcile } from '@/lib/revenue/analytics';
import { isGeminiConfigured } from '@/lib/gemini';
import { cacheGet, cacheSet, hashKeyParts } from '@/lib/cache';
import { getPrompt } from '@/lib/ai/prompts';
import { requestStructuredOutput } from '@/lib/ai/structured';
import type { RevenueDiagnosisOutput } from '@/lib/ai/prompts/revenue-diagnosis';

const querySchema = z.object({
  days: z.coerce.number().int().min(7).max(90).optional().default(30),
  explain: z.enum(['0', '1']).optional().default('0'),
});

function snapDays(days: number): 7 | 28 | 90 {
  if (days <= 10) return 7;
  if (days <= 45) return 28;
  return 90;
}

export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`growth-rev:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const url = new URL(req.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid query' }, { status: 400 });
  }
  try {
    const days = parsed.data.days ?? 30;
    const [legacy, advanced, reconcile] = await Promise.all([
      buildRevenueAnalytics(userId, days),
      getRevenueOverview(userId, snapDays(days)),
      getReconcile(userId, snapDays(days)),
    ]);

    let aiDiagnosis: { summary: string; likelyContributors: string[]; aiPowered: boolean } | null = null;
    if (parsed.data.explain === '1' && advanced.atRisk.length > 0) {
      const top = advanced.atRisk[0];
      const cacheKey = `revenue:diagnosis:${hashKeyParts(userId, top.articleId, String(days))}`;
      const cached = await cacheGet<{ summary: string; likelyContributors: string[] }>(cacheKey);
      if (cached) {
        aiDiagnosis = { ...cached, aiPowered: true };
      } else if (isGeminiConfigured()) {
        try {
          const prompt = getPrompt('revenue-diagnosis', 'v1');
          const out = await requestStructuredOutput<{ summary: string; likelyContributors: string[] }>(prompt, {
            subject: top.title,
            severity: top.severity,
            signals: top.signals,
            verifiedChange: top.atRisk ? `${top.atRisk.formatted} at-risk` : null,
          });
          await cacheSet(cacheKey, out, 24 * 3600);
          aiDiagnosis = { ...out, aiPowered: true };
        } catch {
          aiDiagnosis = null;
        }
      }
    }

    return NextResponse.json({ ok: true, data: { ...legacy, advanced, reconcile, aiDiagnosis } });
  } catch (error) {
    console.error('growth revenue error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to load revenue analytics' }, { status: 500 });
  }
}
