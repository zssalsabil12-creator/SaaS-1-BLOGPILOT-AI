/**
 * Revenue analytics service (Phase 6). Aggregation layer over RevenueEvent,
 * AffiliateClick, and GSC snapshots — grouped Prisma queries, bounded
 * windows, tenant-scoped everywhere. Currency is always explicit
 * ({currency, cents} objects); nothing is ever converted or summed across
 * currencies.
 */

import prisma from '@/lib/prisma';
import { sumByCurrency, formatCents } from '@/lib/monetization/money';
import { compareRevenueWindows, type SeriesComparison } from './series';
import { riskPriority, type ArticleRisk } from './risk';
import { assessArticleRevenueRisk } from './article-risk';
import { classifyAttribution, worstAttribution, type AttributionQuality } from './attribution';

export interface MoneyAmount {
  currency: string;
  cents: number;
  formatted: string;
}

const toMoney = (currency: string, cents: number): MoneyAmount => ({
  currency,
  cents,
  formatted: formatCents(cents, currency),
});

async function loadEvents(userId: string, since: Date, extra?: Record<string, unknown>) {
  return prisma.revenueEvent.findMany({
    where: { userId, occurredAt: { gte: since }, ...(extra ?? {}) },
    select: {
      articleId: true, campaignId: true, linkId: true, externalId: true,
      currency: true, amountCents: true, occurredAt: true,
    },
    take: 5000,
  });
}

async function loadClicks(userId: string, since: Date, extra?: Record<string, unknown>) {
  return prisma.affiliateClick.findMany({
    where: { userId, createdAt: { gte: since }, ...(extra ?? {}) },
    select: { articleId: true, campaignId: true, linkId: true, createdAt: true },
    take: 20000,
  });
}

export interface RevenueOverview {
  days: number;
  trend: SeriesComparison;
  totals: MoneyAmount[];
  quality: {
    worst: AttributionQuality | null;
    partialSharePct: number | null;
    multiCurrency: boolean;
    gscFreshnessDays: number | null;
    warnings: string[];
  };
  topArticles: Array<{ articleId: string; title: string; revenue: MoneyAmount[]; clicks: number; trendPct: number | null }>;
  topCampaigns: Array<{ campaignId: string; productName: string; revenue: MoneyAmount[]; clicks: number; epc: Array<{ currency: string; epc: number }> }>;
  topLinks: Array<{ linkId: string; url: string; clicks: number; revenue: MoneyAmount[] }>;
  growers: Array<{ articleId: string; title: string; changePct: number }>;
  decliners: Array<{ articleId: string; title: string; changePct: number }>;
  atRisk: Array<{ articleId: string; title: string; severity: ArticleRisk['severity']; priority: string; atRisk: MoneyAmount | null; signals: string[] }>;
}

export async function getRevenueOverview(userId: string, days: 7 | 28 | 90): Promise<RevenueOverview> {
  const now = Date.now();
  const since = new Date(now - (2 * days - 1) * 86_400_000);

  const [events, clicks, articles] = await Promise.all([
    loadEvents(userId, since),
    loadClicks(userId, since),
    prisma.article.findMany({ where: { userId }, select: { id: true, title: true, publishedUrl: true, slug: true, siteId: true } }),
  ]);
  const titleOf = new Map(articles.map((a) => [a.id, a.title]));

  const trend = compareRevenueWindows(
    events.map((e) => ({ occurredAt: e.occurredAt, currency: e.currency, amountCents: e.amountCents })),
    clicks.map((c) => ({ createdAt: c.createdAt })),
    days,
    now,
  );
  const totals = sumByCurrency(events.filter((e) => e.occurredAt.getTime() >= now - days * 86_400_000))
    .map((t) => toMoney(t.currency, t.totalCents));

  // Per-article verified sums (current window) + previous-window sums.
  const split = now - days * 86_400_000;
  const curByArticle = new Map<string, typeof events>();
  const prevByArticle = new Map<string, typeof events>();
  for (const e of events) {
    if (!e.articleId) continue;
    const m = e.occurredAt.getTime() >= split ? curByArticle : prevByArticle;
    const list = m.get(e.articleId) ?? [];
    list.push(e);
    m.set(e.articleId, list);
  }
  const clicksByArticle = new Map<string, number>();
  for (const c of clicks) {
    if (!c.articleId || c.createdAt.getTime() < split) continue;
    clicksByArticle.set(c.articleId, (clicksByArticle.get(c.articleId) ?? 0) + 1);
  }

  const sumCents = (list: typeof events) => list.reduce((s, e) => s + e.amountCents, 0);
  const pct = (cur: number, prev: number): number | null =>
    prev > 0 && Number.isFinite(cur) ? ((cur - prev) / prev) * 100 : null;

  const scored = [...curByArticle.entries()].map(([articleId, list]) => {
    const prev = prevByArticle.get(articleId) ?? [];
    return { articleId, list, prevCents: sumCents(prev), changePct: pct(sumCents(list), sumCents(prev)) };
  });
  const byRevenue = [...scored].sort((a, b) => sumCents(b.list) - sumCents(a.list)).slice(0, 8);
  const topArticles = byRevenue.map((s) => ({
    articleId: s.articleId,
    title: titleOf.get(s.articleId) ?? 'Untitled',
    revenue: sumByCurrency(s.list).map((t) => toMoney(t.currency, t.totalCents)),
    clicks: clicksByArticle.get(s.articleId) ?? 0,
    trendPct: s.changePct,
  }));
  const growers = scored
    .filter((s) => s.changePct !== null && (s.changePct as number) >= 20)
    .sort((a, b) => (b.changePct as number) - (a.changePct as number))
    .slice(0, 5)
    .map((s) => ({ articleId: s.articleId, title: titleOf.get(s.articleId) ?? 'Untitled', changePct: s.changePct as number }));
  const decliners = scored
    .filter((s) => s.changePct !== null && (s.changePct as number) <= -20)
    .sort((a, b) => (a.changePct as number) - (b.changePct as number))
    .slice(0, 5)
    .map((s) => ({ articleId: s.articleId, title: titleOf.get(s.articleId) ?? 'Untitled', changePct: s.changePct as number }));

  // Campaigns: revenue + clicks + EPC (verified only).
  const [campaigns, links] = await Promise.all([
    prisma.affiliateCampaign.findMany({ where: { userId }, select: { id: true, productName: true } }),
    prisma.link.findMany({ where: { userId, affiliate: true }, select: { id: true, url: true } }),
  ]);
  const nameOfCampaign = new Map(campaigns.map((c) => [c.id, c.productName]));
  const urlOfLink = new Map(links.map((l) => [l.id, l.url]));
  const byCampaign = new Map<string, typeof events>();
  const clicksByCampaign = new Map<string, number>();
  for (const e of events) {
    if (!e.campaignId || e.occurredAt.getTime() < split) continue;
    const list = byCampaign.get(e.campaignId) ?? [];
    list.push(e);
    byCampaign.set(e.campaignId, list);
  }
  for (const c of clicks) {
    if (!c.campaignId || c.createdAt.getTime() < split) continue;
    clicksByCampaign.set(c.campaignId, (clicksByCampaign.get(c.campaignId) ?? 0) + 1);
  }
  const topCampaigns = [...byCampaign.entries()]
    .map(([campaignId, list]) => {
      const clicksN = clicksByCampaign.get(campaignId) ?? 0;
      const perCur = sumByCurrency(list);
      return {
        campaignId,
        productName: nameOfCampaign.get(campaignId) ?? 'Unknown product',
        revenue: perCur.map((t) => toMoney(t.currency, t.totalCents)),
        clicks: clicksN,
        epc: clicksN > 0 ? perCur.filter((t) => t.totalCents > 0).map((t) => ({ currency: t.currency, epc: t.totalCents / 100 / clicksN })) : [],
      };
    })
    .sort((a, b) => b.revenue.reduce((s, r) => s + r.cents, 0) - a.revenue.reduce((s, r) => s + r.cents, 0))
    .slice(0, 8);

  const byLink = new Map<string, { clicks: number; events: typeof events }>();
  for (const c of clicks) {
    if (c.createdAt.getTime() < split) continue;
    const e = byLink.get(c.linkId) ?? { clicks: 0, events: [] };
    e.clicks += 1;
    byLink.set(c.linkId, e);
  }
  for (const e of events) {
    if (!e.linkId || e.occurredAt.getTime() < split) continue;
    const row = byLink.get(e.linkId) ?? { clicks: 0, events: [] };
    row.events.push(e);
    byLink.set(e.linkId, row);
  }
  const topLinks = [...byLink.entries()]
    .sort((a, b) => b[1].clicks - a[1].clicks)
    .slice(0, 8)
    .map(([linkId, v]) => ({
      linkId,
      url: urlOfLink.get(linkId) ?? 'Unknown link',
      clicks: v.clicks,
      revenue: sumByCurrency(v.events).map((t) => toMoney(t.currency, t.totalCents)),
    }));

  // Revenue at risk: articles with verified revenue in either window.
  const atRisk = await buildAtRisk(userId, [...new Set([...curByArticle.keys(), ...prevByArticle.keys()])].slice(0, 20), days, now, titleOf, articles);

  // Data-quality warnings.
  const qualities = events.map((e) =>
    classifyAttribution({ externalId: e.externalId, articleId: e.articleId, linkId: e.linkId, campaignId: e.campaignId }),
  );
  const partial = qualities.filter((q) => q === 'PARTIAL' || q === 'UNATTRIBUTED').length;
  const warnings: string[] = [];
  if (events.length > 0 && partial / events.length >= 0.3) {
    warnings.push(`${Math.round((partial / events.length) * 100)}% of revenue has partial or missing attribution — import external IDs and link mappings to sharpen it.`);
  }
  const latestSnapshot = await prisma.gscSnapshot.findFirst({
    where: { userId },
    orderBy: { date: 'desc' },
    select: { date: true },
  });
  const gscFreshnessDays = latestSnapshot ? Math.floor((now - latestSnapshot.date.getTime()) / 86_400_000) : null;
  if (gscFreshnessDays === null) warnings.push('No Search Console history — connect GSC and sync to unlock traffic-side diagnosis.');
  else if (gscFreshnessDays > 7) warnings.push(`Search Console history is ${gscFreshnessDays} days old — sync for fresh traffic signals.`);
  if (totals.length > 1) warnings.push('Multiple currencies present — totals are kept separate, never converted.');
  if (trend.limitedData) warnings.push('Limited data in one or both windows — trends are provisional.');

  return {
    days,
    trend,
    totals,
    quality: {
      worst: worstAttribution(events.map((e) => ({ externalId: e.externalId, articleId: e.articleId, linkId: e.linkId, campaignId: e.campaignId }))),
      partialSharePct: events.length > 0 ? Math.round((partial / events.length) * 100) : null,
      multiCurrency: totals.length > 1,
      gscFreshnessDays,
      warnings,
    },
    topArticles,
    topCampaigns,
    topLinks,
    growers,
    decliners,
    atRisk,
  };
}

async function buildAtRisk(
  userId: string,
  articleIds: string[],
  days: number,
  now: number,
  titleOf: Map<string, string>,
  articles: Array<{ id: string; publishedUrl: string | null; slug: string | null; siteId: string | null }>,
): Promise<RevenueOverview['atRisk']> {
  if (articleIds.length === 0) return [];
  const sites = await prisma.connectedSite.findMany({ where: { userId }, select: { id: true, url: true } });
  const siteUrlById = new Map(sites.map((s) => [s.id, s.url]));
  const articleById = new Map(articles.map((a) => [a.id, a]));

  const out: RevenueOverview['atRisk'] = [];
  for (const articleId of articleIds) {
    const meta = articleById.get(articleId);
    if (!meta) continue;
    const assessment = await assessArticleRevenueRisk(
      userId,
      articleId,
      meta,
      (meta.siteId && siteUrlById.get(meta.siteId)) || '',
      days,
      now,
    );
    if (assessment.worst.severity === 'healthy') continue;
    out.push({
      articleId,
      title: titleOf.get(articleId) ?? 'Untitled',
      severity: assessment.worst.severity,
      priority: riskPriority(assessment.worst.severity, assessment.worst.atRisk?.cents ?? 0, assessment.verifiedMagnitudeCents),
      atRisk: assessment.worst.atRisk ? toMoney(assessment.worst.atRisk.currency, assessment.worst.atRisk.cents) : null,
      signals: assessment.worst.signals,
    });
  }
  const order: Record<string, number> = { A: 0, B: 1, C: 2, D: 3 };
  return out.sort((a, b) => (order[a.priority] ?? 9) - (order[b.priority] ?? 9)).slice(0, 10);
}

export interface EntityPerformance {
  entity: 'article' | 'campaign' | 'link';
  id: string;
  label: string;
  days: number;
  clicks: number;
  clicksChangePct: number | null;
  revenue: MoneyAmount[];
  revenueChangePct: number | null;
  epc: Array<{ currency: string; epc: number }>;
  quality: AttributionQuality | null;
  qualityNote: string;
  trend: { range: { start: string; end: string }; byCurrency: Array<{ currency: string; cents: number; changePct: number | null; transactions: number }> };
  related: Array<{ kind: string; id: string | null; label: string; clicks: number; revenue: MoneyAmount[] }>;
  warnings: string[];
}

export async function getEntityPerformance(
  userId: string,
  entity: 'article' | 'campaign' | 'link',
  id: string,
  days: 7 | 28 | 90,
): Promise<EntityPerformance | null> {
  const now = Date.now();
  const since = new Date(now - (2 * days - 1) * 86_400_000);
  const field = entity === 'article' ? 'articleId' : entity === 'campaign' ? 'campaignId' : 'linkId';

  const [labelRow, events, clicks] = await Promise.all([
    entity === 'article'
      ? prisma.article.findFirst({ where: { id, userId }, select: { title: true } })
      : entity === 'campaign'
        ? prisma.affiliateCampaign.findFirst({ where: { id, userId }, select: { productName: true } })
        : prisma.link.findFirst({ where: { id, userId }, select: { url: true } }),
    prisma.revenueEvent.findMany({ where: { userId, [field]: id, occurredAt: { gte: since } }, select: { currency: true, amountCents: true, occurredAt: true, externalId: true, articleId: true, linkId: true, campaignId: true } }),
    prisma.affiliateClick.findMany({ where: { userId, [field]: id, createdAt: { gte: since } }, select: { createdAt: true, articleId: true, campaignId: true, linkId: true } }),
  ]);
  if (!labelRow) return null;
  const label = 'title' in labelRow ? labelRow.title : 'productName' in labelRow ? labelRow.productName : labelRow.url;

  const split = now - days * 86_400_000;
  const inCur = <T extends { occurredAt?: Date; createdAt?: Date }>(r: T) => ((r.occurredAt ?? r.createdAt) as Date).getTime() >= split;
  const curEv = events.filter(inCur);
  const prevEv = events.filter((e) => !inCur(e));
  const sum = (list: typeof events) => list.reduce((s, e) => s + e.amountCents, 0);
  const pct = (c: number, p: number): number | null => (p > 0 ? ((c - p) / p) * 100 : null);

  const byCur = (list: typeof events) => {
    const m = new Map<string, number>();
    for (const e of list) m.set(e.currency, (m.get(e.currency) ?? 0) + e.amountCents);
    return [...m.entries()].map(([currency, cents]) => toMoney(currency, cents));
  };
  const clicksCur = clicks.filter((c) => c.createdAt.getTime() >= split).length;
  const clicksPrev = clicks.length - clicksCur;

  const quality = worstAttribution(events.map((e) => ({ externalId: e.externalId, articleId: e.articleId, linkId: e.linkId, campaignId: e.campaignId })));
  const epc =
    clicksCur > 0
      ? byCur(curEv).filter((r) => r.cents > 0).map((r) => ({ currency: r.currency, epc: r.cents / 100 / clicksCur }))
      : [];

  // Related entities (bounded, same window).
  const related: EntityPerformance['related'] = [];
  if (entity === 'article') {
    const campIds = [...new Set([...clicks.map((c) => c.campaignId), ...events.map((e) => e.campaignId)].filter((x): x is string => !!x))].slice(0, 5);
    if (campIds.length > 0) {
      const camps = await prisma.affiliateCampaign.findMany({ where: { id: { in: campIds }, userId }, select: { id: true, productName: true } });
      for (const cp of camps) {
        const rev = byCur(curEv.filter((e) => e.campaignId === cp.id));
        related.push({
          kind: 'campaign', id: cp.id, label: cp.productName,
          clicks: clicks.filter((c) => c.campaignId === cp.id && c.createdAt.getTime() >= split).length,
          revenue: rev,
        });
      }
    }
  } else if (entity === 'campaign') {
    const artIds = [...new Set([...clicks.map((c) => c.articleId), ...events.map((e) => e.articleId)].filter((x): x is string => !!x))].slice(0, 5);
    if (artIds.length > 0) {
      const arts = await prisma.article.findMany({ where: { id: { in: artIds }, userId }, select: { id: true, title: true } });
      for (const a of arts) {
        related.push({
          kind: 'article', id: a.id, label: a.title,
          clicks: clicks.filter((c) => c.articleId === a.id && c.createdAt.getTime() >= split).length,
          revenue: byCur(curEv.filter((e) => e.articleId === a.id)),
        });
      }
    }
  }

  const warnings: string[] = [];
  if (quality === 'PARTIAL' || quality === 'UNATTRIBUTED') warnings.push('Attribution is partial — article-level revenue may be understated.');
  if (byCur(curEv).length > 1) warnings.push('Multiple currencies — kept separate, never converted.');
  if (events.length + clicks.length < 4) warnings.push('Limited data — trends are provisional.');

  const curByCur = new Map<string, number>();
  const prevByCur = new Map<string, number>();
  for (const e of curEv) curByCur.set(e.currency, (curByCur.get(e.currency) ?? 0) + e.amountCents);
  for (const e of prevEv) prevByCur.set(e.currency, (prevByCur.get(e.currency) ?? 0) + e.amountCents);

  return {
    entity,
    id,
    label,
    days,
    clicks: clicksCur,
    clicksChangePct: pct(clicksCur, clicksPrev),
    revenue: byCur(curEv),
    revenueChangePct: pct(sum(curEv), sum(prevEv)),
    epc,
    quality,
    qualityNote:
      quality === 'VERIFIED'
        ? 'Every event carries an external id plus full article/offer mapping.'
        : quality === 'ATTRIBUTED'
          ? 'Events map to article and offer, but external transaction ids are missing.'
          : quality === 'PARTIAL'
            ? 'Only part of the chain is known — treat article splits as approximate.'
            : quality === 'UNATTRIBUTED'
              ? 'Revenue exists with no mappable article, link, or campaign.'
              : 'No revenue events in range.',
    warnings,
    trend: {
      range: { start: new Date(split).toISOString().slice(0, 10), end: new Date(now).toISOString().slice(0, 10) },
      byCurrency: [...new Set([...curByCur.keys(), ...prevByCur.keys()])].sort().map((currency) => ({
        currency,
        cents: curByCur.get(currency) ?? 0,
        changePct: pct(curByCur.get(currency) ?? 0, prevByCur.get(currency) ?? 0),
        transactions: curEv.filter((e) => e.currency === currency).length,
      })),
    },
    related,
  };
}

export interface ReconcileReport {
  days: number;
  clicksWithoutRevenue: Array<{ kind: 'link' | 'campaign'; id: string; label: string; clicks: number; note: string }>;
  revenueWithoutClicks: Array<{ id: string; label: string; amount: MoneyAmount; note: string }>;
  qualityBreakdown: Record<AttributionQuality, number>;
  notes: string[];
}

export async function getReconcile(userId: string, days: 7 | 28 | 90): Promise<ReconcileReport> {
  const since = new Date(Date.now() - days * 86_400_000);
  const [clicks, events, links, campaigns] = await Promise.all([
    prisma.affiliateClick.findMany({ where: { userId, createdAt: { gte: since } }, select: { linkId: true, campaignId: true } }),
    prisma.revenueEvent.findMany({ where: { userId, occurredAt: { gte: since } }, select: { id: true, linkId: true, campaignId: true, currency: true, amountCents: true, externalId: true, articleId: true } }),
    prisma.link.findMany({ where: { userId, affiliate: true }, select: { id: true, url: true } }),
    prisma.affiliateCampaign.findMany({ where: { userId }, select: { id: true, productName: true } }),
  ]);
  const urlOf = new Map(links.map((l) => [l.id, l.url]));
  const nameOf = new Map(campaigns.map((c) => [c.id, c.productName]));

  const clicksByLink = new Map<string, number>();
  const clicksByCampaign = new Map<string, number>();
  for (const c of clicks) {
    clicksByLink.set(c.linkId, (clicksByLink.get(c.linkId) ?? 0) + 1);
    if (c.campaignId) clicksByCampaign.set(c.campaignId, (clicksByCampaign.get(c.campaignId) ?? 0) + 1);
  }
  const revLinkIds = new Set(events.filter((e) => e.linkId).map((e) => e.linkId as string));
  const revCampaignIds = new Set(events.filter((e) => e.campaignId).map((e) => e.campaignId as string));

  const clicksWithoutRevenue: ReconcileReport['clicksWithoutRevenue'] = [];
  for (const [linkId, n] of [...clicksByLink.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)) {
    if (revLinkIds.has(linkId)) continue;
    clicksWithoutRevenue.push({
      kind: 'link', id: linkId, label: urlOf.get(linkId) ?? linkId, clicks: n,
      note: 'Clicks with no imported revenue — this does NOT mean no conversions (networks report with delays)',
    });
  }
  for (const [campaignId, n] of [...clicksByCampaign.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)) {
    if (revCampaignIds.has(campaignId)) continue;
    clicksWithoutRevenue.push({
      kind: 'campaign', id: campaignId, label: nameOf.get(campaignId) ?? campaignId, clicks: n,
      note: 'Clicks with no imported revenue — import the network CSV to verify',
    });
  }

  const revenueWithoutClicks: ReconcileReport['revenueWithoutClicks'] = events
    .filter((e) => {
      const hasClickRef = (e.linkId && (clicksByLink.get(e.linkId) ?? 0) > 0) || (e.campaignId && (clicksByCampaign.get(e.campaignId) ?? 0) > 0);
      return !hasClickRef;
    })
    .slice(0, 20)
    .map((e) => ({
      id: e.id,
      label: (e.campaignId && nameOf.get(e.campaignId)) || e.externalId || 'Unattributed revenue',
      amount: toMoney(e.currency, e.amountCents),
      note: 'Revenue with no matching tracked clicks — direct traffic, untracked placement, or a mapping gap',
    }));

  const qualityBreakdown: Record<AttributionQuality, number> = { VERIFIED: 0, ATTRIBUTED: 0, PARTIAL: 0, UNATTRIBUTED: 0 };
  for (const e of events) {
    qualityBreakdown[classifyAttribution({ externalId: e.externalId, articleId: e.articleId, linkId: e.linkId, campaignId: e.campaignId })] += 1;
  }

  return {
    days,
    clicksWithoutRevenue: clicksWithoutRevenue.slice(0, 15),
    revenueWithoutClicks,
    qualityBreakdown,
    notes: [
      'A click with no revenue is not proof of no conversion — networks report with delays and incomplete attribution.',
      'Revenue with no clicks usually means direct/untracked traffic or a link-mapping gap worth fixing.',
    ],
  };
}
