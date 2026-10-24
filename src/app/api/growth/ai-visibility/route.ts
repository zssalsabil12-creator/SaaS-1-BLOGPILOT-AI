import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { assessAiVisibility } from '@/lib/growth/insights';
import { assessReadiness } from '@/lib/ai-visibility/readiness';
import { buildAiReferralStats } from '@/lib/ai-visibility/referrers';

const querySchema = z.object({
  articleId: z.string().max(64).optional(),
});

export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`growth-aivis:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const url = new URL(req.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid query' }, { status: 400 });
  }
  try {
    const data = await assessAiVisibility(userId, parsed.data.articleId ?? null);

    // Readiness rollup (deterministic, from current content — always fresh).
    const articles = await prisma.article.findMany({
      where: { userId, status: 'PUBLISHED', ...(parsed.data.articleId ? { id: parsed.data.articleId } : {}) },
      select: { id: true, title: true, content: true, excerpt: true, updatedAt: true, targetKeyword: true, siteId: true },
      orderBy: { updatedAt: 'desc' },
      take: parsed.data.articleId ? 1 : 60,
    });
    const sites = await prisma.connectedSite.findMany({ where: { userId }, select: { id: true, url: true } });
    const hostOf = (siteId: string | null): string | null => {
      const s = sites.find((x) => x.id === siteId);
      if (!s) return null;
      try {
        return new URL(s.url).hostname.toLowerCase().replace(/^www\./, '');
      } catch {
        return null;
      }
    };
    const readiness = articles.map((a) => ({
      articleId: a.id,
      title: a.title,
      ...assessReadiness({
        title: a.title,
        content: a.content ?? '',
        excerpt: a.excerpt,
        updatedAt: a.updatedAt,
        targetKeyword: a.targetKeyword,
        siteHost: hostOf(a.siteId),
      }),
    }));
    const scored = readiness.filter((r) => r.score !== null) as Array<{ score: number }>;
    const avgReadiness = scored.length > 0
      ? Math.round(scored.reduce((s, r) => s + (r.score as number), 0) / scored.length)
      : null;

    // AI referral traffic (observed click referrers only, 90d window).
    const since = new Date();
    since.setUTCDate(since.getUTCDate() - 90);
    const [clicks, revenues] = await Promise.all([
      prisma.affiliateClick.findMany({
        where: { userId, createdAt: { gte: since } },
        select: { referrer: true, articleId: true, campaignId: true },
        take: 20000,
      }),
      prisma.revenueEvent.findMany({
        where: { userId, occurredAt: { gte: since } },
        select: { articleId: true, campaignId: true, currency: true, amountCents: true },
        take: 20000,
      }),
    ]);
    const referrals = buildAiReferralStats(clicks, revenues);

    // Open citation-gap count (active queue, ai-visibility category).
    const openGaps = await prisma.growthOpportunity.count({
      where: { userId, category: 'ai-visibility', status: { in: ['NEW', 'SEEN', 'IN_PROGRESS'] } },
    });

    return NextResponse.json({
      ok: true,
      data: {
        ...data,
        method: 'Measure → Explain → Act. Scores assess citation readiness (structure, FAQ, freshness) — not scraped AI answers.',
        readiness: { items: readiness, avgScore: avgReadiness, trustLevel: 'READINESS_SIGNAL' as const },
        referrals,
        openOpportunities: openGaps,
      },
    });
  } catch (error) {
    console.error('growth ai-visibility error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to assess AI visibility' }, { status: 500 });
  }
}
