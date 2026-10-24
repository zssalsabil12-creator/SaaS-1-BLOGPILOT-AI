/**
 * Per-article risk inputs (Phase 6, shared).
 *
 * Single place that assembles GSC halves + click halves + per-currency
 * revenue halves for one article. Used by the revenue overview service and
 * the revenue-gap opportunity source so both see identical numbers.
 */

import prisma from '@/lib/prisma';
import { aggregateDaily } from '@/lib/gsc-trends';
import { assessArticleRisk, type ArticleRisk } from './risk';
import { matchPageToArticle } from '@/lib/growth/gsc-history';

export interface ArticleRiskAssessment {
  articleId: string;
  windows: { days: number; split: number; now: number };
  clicksCur: number;
  clicksPrev: number;
  currencies: string[];
  /** Worst severity across the article's currencies, with its risk. */
  worst: ArticleRisk;
  perCurrency: Array<{ currency: string | null; risk: ArticleRisk }>;
  gscCoverageDays: number;
  /** Cross-currency cent magnitude for priority banding ONLY (never money). */
  verifiedMagnitudeCents: number;
}

export async function assessArticleRevenueRisk(
  userId: string,
  articleId: string,
  article: { publishedUrl: string | null; slug: string | null; siteId: string | null },
  siteUrl: string,
  days: number,
  now: number = Date.now(),
): Promise<ArticleRiskAssessment> {
  const split = now - days * 86_400_000;
  const rangeStart = new Date(now - (2 * days + 2) * 86_400_000);

  const [clickRows, eventRows, snaps] = await Promise.all([
    prisma.affiliateClick.findMany({
      where: { userId, articleId, createdAt: { gte: new Date(rangeStart.getTime()) } },
      select: { createdAt: true },
    }),
    prisma.revenueEvent.findMany({
      where: { userId, articleId, occurredAt: { gte: new Date(rangeStart.getTime()) } },
      select: { occurredAt: true, amountCents: true, currency: true },
    }),
    prisma.gscSnapshot.findMany({
      where: { userId, dimension: 'page', windowDays: 1, date: { gte: rangeStart } },
      select: { key: true, date: true, clicks: true, impressions: true, ctr: true, position: true },
      take: 20000,
    }),
  ]);

  const refs = [{ id: articleId, slug: article.slug, publishedUrl: article.publishedUrl }];
  const mine = snaps
    .filter((s) => matchPageToArticle(s.key, siteUrl, refs) === articleId)
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  const half = Math.floor(mine.length / 2);
  const toMetric = (r: (typeof mine)[number]) => ({ clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position });
  const curAgg = mine.length >= 4 ? aggregateDaily(mine.slice(half).map(toMetric)) : null;
  const prevAgg = mine.length >= 4 ? aggregateDaily(mine.slice(0, half).map(toMetric)) : null;

  const clicksCur = clickRows.filter((r) => r.createdAt.getTime() >= split).length;
  const clicksPrev = clickRows.length - clicksCur;

  const byCur = new Map<string, { cur: number; prev: number }>();
  for (const e of eventRows) {
    const slot = byCur.get(e.currency) ?? { cur: 0, prev: 0 };
    if (e.occurredAt.getTime() >= split) slot.cur += e.amountCents;
    else slot.prev += e.amountCents;
    byCur.set(e.currency, slot);
  }

  const order = { severe: 0, moderate: 1, monetizing: 2, healthy: 3 } as const;
  const perCurrency: ArticleRiskAssessment['perCurrency'] = [];
  const currencies = byCur.size > 0 ? [...byCur.keys()] : [null];
  for (const currency of currencies) {
    const slot = currency === null ? { cur: 0, prev: 0 } : (byCur.get(currency) as { cur: number; prev: number });
    perCurrency.push({
      currency,
      risk: assessArticleRisk({
        gscCur: curAgg,
        gscPrev: prevAgg,
        clicksCur,
        clicksPrev,
        currency,
        revenueCurCents: slot.cur,
        revenuePrevCents: slot.prev,
      }),
    });
  }
  let worst = perCurrency[0].risk;
  for (const p of perCurrency) {
    if (order[p.risk.severity] < order[worst.severity]) worst = p.risk;
  }

  return {
    articleId,
    windows: { days, split, now },
    clicksCur,
    clicksPrev,
    currencies: [...byCur.keys()],
    worst,
    perCurrency,
    gscCoverageDays: mine.length,
    verifiedMagnitudeCents: eventRows.reduce((s, e) => s + e.amountCents, 0),
  };
}
