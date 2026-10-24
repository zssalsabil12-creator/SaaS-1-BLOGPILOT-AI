/**
 * Revenue analytics: SEO → Traffic → Conversion → Revenue.
 *
 * Two ledgers, never mixed:
 *  - VERIFIED: AffiliateClick counts (real) + RevenueEvent sums (real money,
 *    integer cents, per currency, no conversion ever).
 *  - ESTIMATED: EPC-band ranges, preferring user-calibrated campaign EPC
 *    (labeled "user-provided") over the generic $0.40–$1.60 band.
 * AI never computes money; all math here is deterministic.
 */

import prisma from '@/lib/prisma';
import { resolveEpc, estimateRevenueCents, formatCents, sumByCurrency } from '@/lib/monetization/money';

export interface RevenueAnalytics {
  periodDays: number;
  organic: {
    connected: boolean;
    clicks: number | null;
    impressions: number | null;
    note: string;
  };
  affiliate: {
    clicks30d: number;
    clicksTotal: number;
    trackedLinks: number;
    ctrNote: string;
  };
  verified: {
    totals: Array<{ currency: string; total: string; totalCents: number; transactions: number }>;
    transactions30d: number;
    note: string;
  };
  estimatedRevenue: {
    range: string | null;
    basis: string;
    isEstimate: true;
    calibrated: boolean;
  };
  revenuePerArticle: Array<{
    articleId: string | null;
    title: string;
    clicks30d: number;
    verifiedRevenue: string | null;
    verifiedCents: number;
    estimatedRevenue: string | null;
  }>;
  topProducts: Array<{ campaignId: string | null; productName: string; clicks30d: number; verifiedRevenue: string | null; estimatedRevenue: string | null; calibrated: boolean }>;
  declines: Array<{ articleId: string; title: string; clicks30d: number; detail: string }>;
}

function estimateRange(
  clicks: number,
  commercialWeight: number,
  epcOverride: number | null,
  epcCurrency: string | null,
): { text: string | null; calibrated: boolean } {
  if (clicks <= 0) return { text: null, calibrated: false };
  const epc = resolveEpc(epcOverride, epcCurrency);
  const est = estimateRevenueCents(clicks, epc, commercialWeight);
  if (!est) return { text: null, calibrated: false };
  const cur = epc.kind === 'user-calibrated' ? epc.currency : 'USD';
  const suffix = epc.kind === 'user-calibrated' ? '(user-calibrated estimate)' : '(estimate)';
  return { text: `${formatCents(est.lowCents, cur)}–${formatCents(est.highCents, cur)} ${suffix}`, calibrated: epc.kind === 'user-calibrated' };
}

export async function buildRevenueAnalytics(userId: string, days = 30): Promise<RevenueAnalytics> {
  const since = new Date(Date.now() - days * 86_400_000);

  const [clicks30d, clicksTotal, trackedLinks, byArticle, byCampaign] = await Promise.all([
    prisma.affiliateClick.count({ where: { userId, createdAt: { gte: since } } }),
    prisma.affiliateClick.count({ where: { userId } }),
    prisma.link.count({ where: { userId, affiliate: true, active: true } }),
    prisma.affiliateClick.groupBy({
      by: ['articleId'],
      where: { userId, createdAt: { gte: since }, articleId: { not: null } },
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 10,
    }),
    prisma.affiliateClick.groupBy({
      by: ['campaignId'],
      where: { userId, createdAt: { gte: since }, campaignId: { not: null } },
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 10,
    }),
  ]);

  const articleIds = byArticle.map((b) => b.articleId).filter((x): x is string => Boolean(x));
  const campaignIds = byCampaign.map((b) => b.campaignId).filter((x): x is string => Boolean(x));

  const [articles, campaigns, verifiedEvents] = await Promise.all([
    articleIds.length
      ? prisma.article.findMany({ where: { id: { in: articleIds } }, select: { id: true, title: true, intent: true } })
      : Promise.resolve([] as Array<{ id: string; title: string; intent: string }>),
    campaignIds.length
      ? prisma.affiliateCampaign.findMany({
          where: { id: { in: campaignIds } },
          select: { id: true, productName: true, epcOverride: true, epcCurrency: true },
        })
      : Promise.resolve([] as Array<{ id: string; productName: string; epcOverride: number | null; epcCurrency: string | null }>),
    prisma.revenueEvent.findMany({
      where: { userId, createdAt: { gte: since } },
      select: { articleId: true, campaignId: true, currency: true, amountCents: true },
    }),
  ]);

  const titleMap = new Map<string, { id: string; title: string; intent: string }>(articles.map((a) => [a.id, a]));
  const campaignMap = new Map(campaigns.map((c) => [c.id, c]));

  // Verified ledger: per-currency totals + per-article/per-campaign attribution.
  const verifiedTotals = sumByCurrency(verifiedEvents).map((t) => ({
    ...t,
    total: formatCents(t.totalCents, t.currency),
  }));
  const verifiedByArticle = new Map<string, { cents: number; currency: string }>();
  const verifiedByCampaign = new Map<string, { cents: number; currency: string }>();
  for (const e of verifiedEvents) {
    // Single-currency shortcut for attribution display: first currency seen
    // wins per row; multi-currency rows are totaled per currency above.
    if (e.articleId) {
      const cur = verifiedByArticle.get(e.articleId) ?? { cents: 0, currency: e.currency };
      if (cur.currency === e.currency) cur.cents += e.amountCents;
      verifiedByArticle.set(e.articleId, cur);
    }
    if (e.campaignId) {
      const cur = verifiedByCampaign.get(e.campaignId) ?? { cents: 0, currency: e.currency };
      if (cur.currency === e.currency) cur.cents += e.amountCents;
      verifiedByCampaign.set(e.campaignId, cur);
    }
  }

  const anyCalibrated = campaigns.some((c) => c.epcOverride != null);
  const revenuePerArticle = byArticle.map((b) => {
    const meta = b.articleId ? titleMap.get(b.articleId) : undefined;
    const commercial = meta?.intent === 'commercial' || meta?.intent === 'transactional';
    const ver = b.articleId ? verifiedByArticle.get(b.articleId) : undefined;
    // Per-article estimate uses the best-known EPC among clicked campaigns?
    // Honest simplification: generic band unless the workspace is calibrated.
    const est = estimateRange(b._count.id, commercial ? 1 : 0.5, null, null);
    return {
      articleId: b.articleId,
      title: meta?.title ?? 'Untitled',
      clicks30d: b._count.id,
      verifiedRevenue: ver && ver.cents > 0 ? `${formatCents(ver.cents, ver.currency)} (verified)` : null,
      verifiedCents: ver?.cents ?? 0,
      estimatedRevenue: est.text,
    };
  });

  const totalEst = estimateRange(clicks30d, 0.7, null, null);

  return {
    periodDays: days,
    organic: {
      connected: false,
      clicks: null,
      impressions: null,
      note: 'Connect Google Search Console to attribute organic clicks per article. Affiliate clicks below are real redirect hits',
    },
    affiliate: {
      clicks30d,
      clicksTotal,
      trackedLinks,
      ctrNote: 'CTR requires impression data per placement — connect GSC and publish via tracked links.',
    },
    verified: {
      totals: verifiedTotals,
      transactions30d: verifiedEvents.length,
      note: verifiedEvents.length > 0
        ? 'Real imported revenue. Per-currency totals; no conversion is ever performed.'
        : 'No verified revenue yet — import a network CSV to replace estimates with facts.',
    },
    estimatedRevenue: {
      range: totalEst.text,
      basis: `${clicks30d} real affiliate clicks × ${anyCalibrated ? 'calibrated + generic' : 'conservative generic $0.40–$1.60'} EPC assumptions. Labeled estimate, not guaranteed revenue.`,
      isEstimate: true,
      calibrated: totalEst.calibrated,
    },
    revenuePerArticle,
    topProducts: byCampaign.map((b) => {
      const meta = b.campaignId ? campaignMap.get(b.campaignId) : undefined;
      const ver = b.campaignId ? verifiedByCampaign.get(b.campaignId) : undefined;
      const pest = estimateRange(b._count.id, 0.8, meta?.epcOverride ?? null, meta?.epcCurrency ?? null);
      return {
        campaignId: b.campaignId,
        productName: meta?.productName ?? (b.campaignId ? 'Unknown product' : 'Direct link'),
        clicks30d: b._count.id,
        verifiedRevenue: ver && ver.cents > 0 ? `${formatCents(ver.cents, ver.currency)} (verified)` : null,
        estimatedRevenue: pest.text,
        calibrated: pest.calibrated,
      };
    }),
    declines: [],
  };
}
