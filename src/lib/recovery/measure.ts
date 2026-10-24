/**
 * Recovery measurement (Phase 6). Before/after comparison around the
 * recovery application date stored in the opportunity's EXECUTE action row.
 *
 * Language rule: reports say "After recovery", never "Recovery caused X".
 * Incomplete windows produce explicit warnings, never zero-filled claims.
 * Matching 28d windows are preferred; shorter available history shortens
 * both windows symmetrically and says so.
 */

import prisma from '@/lib/prisma';
import { aggregateDaily } from '@/lib/gsc-trends';
import { matchPageToArticle } from '@/lib/growth/gsc-history';

export interface MetricBeforeAfter {
  label: string;
  before: string;
  after: string;
  changePct: number | null;
  source: string;
  basedOn: string;
}

export interface RecoveryMeasurement {
  opportunityId: string;
  articleId: string;
  appliedAt: string;
  version: number | null;
  windowDays: number;
  metrics: MetricBeforeAfter[];
  warnings: string[];
}

interface RecoveryMeta {
  appliedAt: string;
  version?: number;
}

function fmtPct(v: number | null): string {
  if (v === null) return 'insufficient data';
  return `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;
}

export async function measureRecovery(
  userId: string,
  opportunityId: string,
): Promise<RecoveryMeasurement | null> {
  const opp = await prisma.growthOpportunity.findFirst({
    where: { id: opportunityId, userId },
    select: { id: true, targetId: true },
  });
  if (!opp || !opp.targetId) return null;
  const articleId = opp.targetId;

  // Recovery metadata lives in the EXECUTE action row written at apply time.
  const execRow = await prisma.opportunityAction.findFirst({
    where: { userId, opportunityId, action: 'EXECUTE' },
    orderBy: { createdAt: 'desc' },
    select: { result: true, createdAt: true },
  });
  const meta = (execRow?.result ?? {}) as Partial<RecoveryMeta>;
  const appliedAtMs = meta.appliedAt ? new Date(meta.appliedAt).getTime() : execRow?.createdAt.getTime() ?? null;
  if (!appliedAtMs || Number.isNaN(appliedAtMs)) return null;
  const appliedAt = new Date(appliedAtMs);

  const article = await prisma.article.findFirst({
    where: { id: articleId, userId },
    select: { publishedUrl: true, slug: true, siteId: true },
  });
  const site = article?.siteId
    ? await prisma.connectedSite.findFirst({ where: { id: article.siteId, userId }, select: { url: true } })
    : null;
  const refs = article ? [{ id: articleId, slug: article.slug, publishedUrl: article.publishedUrl }] : [];
  const siteUrl = site?.url ?? '';

  // Available history determines the window: prefer 28d, shrink honestly.
  const day = 86_400_000;
  const daysSinceApply = Math.floor((Date.now() - appliedAtMs) / day);
  const windowDays = Math.max(7, Math.min(28, daysSinceApply));
  const warnings: string[] = [];
  if (daysSinceApply < 7) {
    warnings.push('Less than 7 days since recovery — early signal only, not a verdict.');
  }
  if (windowDays < 28) {
    warnings.push(`Only ${windowDays}d of post-recovery history available — both windows shortened to match.`);
  }

  const beforeStart = new Date(appliedAtMs - windowDays * day);
  const afterEnd = new Date(appliedAtMs + windowDays * day);

  const [snaps, clicks, events] = await Promise.all([
    prisma.gscSnapshot.findMany({
      where: { userId, dimension: 'page', windowDays: 1, date: { gte: beforeStart } },
      select: { key: true, date: true, clicks: true, impressions: true, ctr: true, position: true },
      take: 20000,
    }),
    prisma.affiliateClick.findMany({
      where: { userId, articleId, createdAt: { gte: beforeStart } },
      select: { createdAt: true },
    }),
    prisma.revenueEvent.findMany({
      where: { userId, articleId, occurredAt: { gte: beforeStart } },
      select: { occurredAt: true, amountCents: true },
    }),
  ]);

  const mine = snaps.filter((s) => matchPageToArticle(s.key, siteUrl, refs) === articleId);
  const toMetric = (r: (typeof mine)[number]) => ({ clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position });
  const beforeSnaps = mine.filter((s) => s.date.getTime() < appliedAtMs);
  const afterSnaps = mine.filter((s) => s.date.getTime() >= appliedAtMs && s.date.getTime() < afterEnd.getTime());
  const beforeAgg = beforeSnaps.length >= 3 ? aggregateDaily(beforeSnaps.map(toMetric)) : null;
  const afterAgg = afterSnaps.length >= 3 ? aggregateDaily(afterSnaps.map(toMetric)) : null;
  if (!beforeAgg || !afterAgg) {
    warnings.push('Search history is thin on one side of the recovery date — position/click reads are provisional.');
  }

  const clicksBefore = clicks.filter((c) => c.createdAt.getTime() < appliedAtMs).length;
  const clicksAfter = clicks.filter((c) => c.createdAt.getTime() >= appliedAtMs).length;
  const revBefore = events.filter((e) => e.occurredAt.getTime() < appliedAtMs).reduce((s, e) => s + e.amountCents, 0);
  const revAfter = events.filter((e) => e.occurredAt.getTime() >= appliedAtMs).reduce((s, e) => s + e.amountCents, 0);

  const pct = (cur: number, prev: number): number | null => (prev > 0 ? ((cur - prev) / prev) * 100 : null);

  const metrics: MetricBeforeAfter[] = [
    {
      label: 'Search position',
      before: beforeAgg ? `#${beforeAgg.position.toFixed(1)}` : 'unknown',
      after: afterAgg ? `#${afterAgg.position.toFixed(1)}` : 'unknown',
      changePct: null, // positions compare as places, not percents
      source: 'Google Search Console',
      basedOn: `${beforeSnaps.length}d before / ${afterSnaps.length}d after`,
    },
    {
      label: 'Search clicks',
      before: String(Math.round(beforeAgg?.clicks ?? 0)),
      after: String(Math.round(afterAgg?.clicks ?? 0)),
      changePct: beforeAgg && afterAgg && beforeAgg.clicks > 0 ? pct(afterAgg.clicks, beforeAgg.clicks) : null,
      source: 'Google Search Console',
      basedOn: `${beforeSnaps.length}d before / ${afterSnaps.length}d after`,
    },
    {
      label: 'Affiliate clicks',
      before: String(clicksBefore),
      after: String(clicksAfter),
      changePct: pct(clicksAfter, clicksBefore),
      source: 'Affiliate clicks',
      basedOn: `${windowDays}d before / ${windowDays}d after`,
    },
    {
      label: 'Verified revenue',
      before: `${revBefore}¢`,
      after: `${revAfter}¢`,
      changePct: pct(revAfter, revBefore),
      source: 'Verified revenue',
      basedOn: `${windowDays}d before / ${windowDays}d after`,
    },
  ];

  return {
    opportunityId,
    articleId,
    appliedAt: appliedAt.toISOString(),
    version: typeof meta.version === 'number' ? meta.version : null,
    windowDays,
    metrics,
    warnings,
  };
}
