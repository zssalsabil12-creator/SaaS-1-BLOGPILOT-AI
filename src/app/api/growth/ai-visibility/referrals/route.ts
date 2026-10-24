import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { buildAiReferralStats } from '@/lib/ai-visibility/referrers';

const querySchema = z.object({
  days: z.coerce.number().int().min(1).max(180).optional().default(90),
  articleId: z.string().max(64).optional(),
});

/**
 * Observed AI referral traffic. Classified ONLY from stored HTTP referrers
 * on tracked affiliate clicks — unknown/missing referrers are reported as
 * such, never as zero AI visits.
 */
export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`aivis-ref:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const url = new URL(req.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid query' }, { status: 400 });
  }
  try {
    const since = new Date();
    since.setUTCDate(since.getUTCDate() - parsed.data.days);
    const where = {
      userId,
      createdAt: { gte: since },
      ...(parsed.data.articleId ? { articleId: parsed.data.articleId } : {}),
    };
    const [clicks, revenues, articles] = await Promise.all([
      prisma.affiliateClick.findMany({
        where,
        select: { referrer: true, articleId: true, campaignId: true },
        take: 20000,
      }),
      prisma.revenueEvent.findMany({
        where: { userId, occurredAt: { gte: since }, ...(parsed.data.articleId ? { articleId: parsed.data.articleId } : {}) },
        select: { articleId: true, campaignId: true, currency: true, amountCents: true },
        take: 20000,
      }),
      prisma.article.findMany({ where: { userId }, select: { id: true, title: true } }),
    ]);
    const titles = new Map(articles.map((a) => [a.id, a.title]));
    const stats = buildAiReferralStats(clicks, revenues);
    return NextResponse.json({
      ok: true,
      data: {
        ...stats,
        bySource: stats.bySource.map((r) => ({
          ...r,
          articleTitles: r.articleIds.map((id) => titles.get(id) ?? 'Untitled').slice(0, 5),
        })),
        method: 'HTTP referrer classification on tracked affiliate clicks. Missing referrers are reported, not treated as zero AI visits.',
      },
    });
  } catch (error) {
    console.error('ai referrals error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to load AI referrals' }, { status: 500 });
  }
}
