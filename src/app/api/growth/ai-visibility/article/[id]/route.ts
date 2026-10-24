import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { assessReadiness, assessEvidenceQuality, externalReferences } from '@/lib/ai-visibility/readiness';
import { buildAiReferralStats } from '@/lib/ai-visibility/referrers';
import { diagnoseMonetizationHealth } from '@/lib/monetization/health';
import { checkDensity } from '@/lib/monetization/placements';

const paramsSchema = z.object({ id: z.string().min(1).max(64) });

/**
 * Full per-article AI visibility assessment: readiness, evidence quality,
 * competitor comparison (stored insights), revenue context, and AI
 * referral attribution for the article. All deterministic; AI wording is
 * available separately via /explain.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`growth-aivis-article:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const rawParams = await ctx.params;
  const parsedParams = paramsSchema.safeParse(rawParams);
  if (!parsedParams.success) {
    return NextResponse.json({ ok: false, error: 'Invalid article id' }, { status: 400 });
  }
  const articleId = parsedParams.data.id;

  try {
    const article = await prisma.article.findFirst({
      where: { id: articleId, userId },
      select: {
        id: true, title: true, content: true, excerpt: true, updatedAt: true,
        targetKeyword: true, intent: true, siteId: true, status: true,
      },
    });
    if (!article) {
      return NextResponse.json({ ok: false, error: 'Article not found' }, { status: 404 });
    }

    const sites = await prisma.connectedSite.findMany({ where: { userId }, select: { id: true, url: true } });
    const siteUrl = sites.find((s) => s.id === article.siteId)?.url ?? '';
    let siteHost: string | null = null;
    try {
      siteHost = new URL(siteUrl).hostname.toLowerCase().replace(/^www\./, '');
    } catch { /* leave null */ }

    const readiness = assessReadiness({
      title: article.title,
      content: article.content ?? '',
      excerpt: article.excerpt,
      updatedAt: article.updatedAt,
      targetKeyword: article.targetKeyword,
      siteHost,
    });
    const refs = externalReferences(article.content ?? '', siteHost);
    const evidenceQuality = assessEvidenceQuality(article.content ?? '', refs, article.updatedAt);

    // Competitor comparison on the same keyword (stored evidence only).
    // SQLite has no case-insensitive mode: match the stored forms directly.
    const kw = (article.targetKeyword || '').trim().toLowerCase();
    const kwForms = [...new Set([article.targetKeyword as string, kw])];
    const rivals = kw
      ? await prisma.competitorInsight.findMany({
        where: { userId, keyword: { in: kwForms } },
        select: {
          keyword: true, competitorUrl: true, position: true, title: true,
          hasFaq: true, hasTable: true, hasComparison: true, hasPricing: true,
          hasCta: true, wordCount: true, commercialIntent: true,
          capturedAt: true, evidenceJson: true,
          competitor: { select: { domain: true } },
        },
        take: 10,
      })
      : [];
    const rivalViews = rivals.map((r) => {
      const ev = (r.evidenceJson ?? {}) as Record<string, unknown>;
      const fy = ev['freshnessYear'];
      return {
        domain: r.competitor.domain,
        keyword: r.keyword,
        position: r.position,
        title: r.title,
        url: r.competitorUrl,
        hasFaq: r.hasFaq,
        hasTable: r.hasTable,
        hasComparison: r.hasComparison,
        hasPricing: r.hasPricing,
        hasCta: r.hasCta,
        wordCount: r.wordCount,
        freshnessYear: typeof fy === 'number' && Number.isFinite(fy) ? fy : null,
        commercialIntent: r.commercialIntent,
        capturedAt: r.capturedAt.toISOString(),
      };
    });

    // Revenue context: verified cents + clicks for prioritization.
    const [revenueRows, clicks30d] = await Promise.all([
      prisma.revenueEvent.findMany({ where: { userId, articleId }, select: { amountCents: true } }),
      prisma.affiliateClick.count({
        where: { userId, articleId, createdAt: { gte: new Date(Date.now() - 30 * 86_400_000) } },
      }),
    ]);
    const verifiedCents = revenueRows.reduce((s, r) => s + r.amountCents, 0);

    // AI referrals landing on this article (observed only).
    const since = new Date();
    since.setUTCDate(since.getUTCDate() - 90);
    const [clicks, revenues] = await Promise.all([
      prisma.affiliateClick.findMany({
        where: { userId, articleId, createdAt: { gte: since } },
        select: { referrer: true, articleId: true, campaignId: true },
        take: 5000,
      }),
      prisma.revenueEvent.findMany({
        where: { userId, articleId, occurredAt: { gte: since } },
        select: { articleId: true, campaignId: true, currency: true, amountCents: true },
        take: 5000,
      }),
    ]);
    const referrals = buildAiReferralStats(clicks, revenues);

    // Monetization health snapshot (for combined SEO+monetization guidance).
    const density = checkDensity(article.content ?? '');
    const health = diagnoseMonetizationHealth({
      intent: article.intent,
      hasOffer: density.totalAffiliateLinks > 0,
      bestRelevance: 0,
      offerCountryKnown: false,
      offerCountryMismatch: false,
      decisionSectionExists: /^#{2,3}\s+.*\b(vs\.?|versus|comparison|verdict|review)\b/im.test(article.content ?? ''),
      ctaPresent: /\[([^\]]+)\]\(https?:\/\//.test(article.content ?? ''),
      ctaMatchesIntent: true,
      affiliateLinkCount: density.totalAffiliateLinks,
      densityFlags: density.flags,
      unsafeLinks: 0,
      clicks30d,
      verifiedRevenueCents: verifiedCents,
      gscImpressions28d: null,
    });

    return NextResponse.json({
      ok: true,
      data: {
        article: { id: article.id, title: article.title, status: article.status, targetKeyword: article.targetKeyword },
        readiness,
        evidenceQuality,
        externalReferences: refs.slice(0, 10),
        competitors: rivalViews,
        revenue: { verifiedCents, clicks30d },
        referrals,
        monetizationHealth: { score: health.score, needsAttention: health.needsAttention },
      },
    });
  } catch (error) {
    console.error('ai-visibility article error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to assess article' }, { status: 500 });
  }
}
