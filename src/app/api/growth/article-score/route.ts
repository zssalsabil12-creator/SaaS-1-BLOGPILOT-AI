import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { scoreArticleRevenue } from '@/lib/growth/ask-and-score';
import { getEntityPerformance } from '@/lib/revenue/analytics';
import { assessArticleRevenueRisk } from '@/lib/revenue/article-risk';

const querySchema = z.object({
  articleId: z.string().min(1).max(64),
});

export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`growth-score:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const url = new URL(req.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid query' }, { status: 400 });
  }
  const score = await scoreArticleRevenue(userId, parsed.data.articleId);
  if (!score) {
    return NextResponse.json({ ok: false, error: 'Article not found' }, { status: 404 });
  }
  // Revenue intelligence: verified trend, risk, top offer, recovery warning.
  // Best-effort enrichment — never fails the score itself.
  let revenueIntel: {
    trendPct: number | null;
    risk: string;
    riskSignals: string[];
    topOffer: string | null;
    recoveryWarning: string | null;
    quality: string | null;
  } | null = null;
  try {
    const [perf, meta] = await Promise.all([
      getEntityPerformance(userId, 'article', parsed.data.articleId, 28),
      prisma.article.findFirst({
        where: { id: parsed.data.articleId, userId },
        select: { publishedUrl: true, slug: true, siteId: true },
      }),
    ]);
    if (perf && meta) {
      const site = meta.siteId
        ? await prisma.connectedSite.findFirst({ where: { id: meta.siteId, userId }, select: { url: true } })
        : null;
      const assessment = await assessArticleRevenueRisk(
        userId,
        parsed.data.articleId,
        meta,
        site?.url ?? '',
        28,
      );
      const topCampaign = perf.related.find((r) => r.kind === 'campaign');
      revenueIntel = {
        trendPct: perf.revenueChangePct,
        risk: assessment.worst.severity,
        riskSignals: assessment.worst.signals,
        topOffer: topCampaign?.label ?? null,
        recoveryWarning:
          assessment.worst.severity === 'healthy'
            ? null
            : `Monetization ${assessment.worst.severity}: ${assessment.worst.signals[0] ?? 'declining signals'} — open a recovery brief.`,
        quality: perf.quality,
      };
    }
  } catch (err) {
    console.warn('[article-score] revenue intel enrichment failed:', err instanceof Error ? err.message : err);
  }
  return NextResponse.json({ ok: true, data: { ...score, revenueIntel } });
}
