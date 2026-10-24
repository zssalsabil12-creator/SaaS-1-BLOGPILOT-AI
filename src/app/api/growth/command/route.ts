import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { assessReadiness } from '@/lib/ai-visibility/readiness';
import { buildAiReferralStats } from '@/lib/ai-visibility/referrers';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';

const querySchema = z.object({ siteId: z.string().max(64).optional() });

/**
 * Command Center dataset (Phase 10). One bounded call for the home screen:
 * honest metrics (every value carries its trust label), the deterministic
 * Today's Growth Plan, and freshness stamps. No new tables — everything is
 * derived from existing workspace rows.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid query' }, { status: 400 });
  }
  // Site context (Phase 11): optional siteId scopes the whole dataset.
  // Members without a site see workspace sites only — never personal rows.
  let userId: string;
  let memberSiteIds: string[] | null = null;
  try {
    const { authorizeSite } = await import('@/lib/agency/route-scope');
    const scope = await authorizeSite(req, parsed.data.siteId ?? null, 'viewer');
    userId = scope.ownerId;
    memberSiteIds = scope.memberSiteIds;
  } catch (e) {
    const code = getErrorStatus(e) === 401 ? 401 : 403;
    return NextResponse.json({ ok: false, error: getErrorMessage(e, 'Access denied') }, { status: code });
  }
  const rl = await checkRateLimit(`growth-command:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }

  const days28 = new Date(Date.now() - 28 * 86_400_000);
  const days30 = new Date(Date.now() - 30 * 86_400_000);
  const days90 = new Date(Date.now() - 90 * 86_400_000);

  // Effective site set: explicit site, member workspace sites, or all mine.
  const onlySite = parsed.data.siteId ?? null;
  const scopedSites = memberSiteIds ?? null;

  const [sites, opps, articles] = await Promise.all([
    prisma.connectedSite.findMany({
      where: {
        userId,
        ...(onlySite ? { id: onlySite } : {}),
        ...(scopedSites && !onlySite ? { id: { in: scopedSites } } : {}),
      },
      select: { id: true, gscProperty: true, gscLastSyncAt: true },
      take: 20,
    }),
    prisma.growthOpportunity.findMany({
      where: {
        userId,
        status: { in: ['NEW', 'SEEN', 'IN_PROGRESS'] },
        ...(onlySite
          ? { OR: [{ siteId: onlySite }, { siteId: null }] }
          : scopedSites
            ? { OR: [{ siteId: { in: scopedSites } }, { siteId: null }] }
            : {}),
      },
      orderBy: [{ priorityScore: 'desc' }, { lastSeenAt: 'desc' }],
      take: 30,
      select: {
        id: true, title: true, category: true, priority: true, priorityScore: true,
        impact: true, confidence: true, effort: true, description: true,
        actionType: true, targetKind: true, targetId: true, payload: true,
        lastSeenAt: true,
      },
    }),
    prisma.article.findMany({
      where: {
        userId, status: 'PUBLISHED',
        ...(onlySite ? { siteId: onlySite } : {}),
        ...(scopedSites && !onlySite ? { siteId: { in: scopedSites } } : {}),
      },
      select: { id: true, siteId: true, title: true, content: true, excerpt: true, updatedAt: true, targetKeyword: true },
      orderBy: { updatedAt: 'desc' },
      take: 60,
    }),
  ]);

  // GSC observed metrics (stored snapshots only).
  const gscSiteIds = sites.filter((s) => s.gscProperty).map((s) => s.id);
  let clicks28d: number | null = null;
  let keywords: number | null = null;
  let clicksSeries: Array<{ date: string; clicks: number }> = [];
  if (gscSiteIds.length > 0) {
    const [clickRows, queryRows, seriesRows] = await Promise.all([
      prisma.gscSnapshot.aggregate({
        where: { userId, siteId: { in: gscSiteIds }, dimension: 'page', windowDays: 1, date: { gte: days28 } },
        _sum: { clicks: true },
      }),
      prisma.gscSnapshot.groupBy({
        by: ['key'],
        where: { userId, siteId: { in: gscSiteIds }, dimension: 'query', windowDays: 1, date: { gte: days28 } },
        _sum: { clicks: true },
      }),
      // The daily observed click series — the console draws its sparkline
      // from this, never from a fabricated trend.
      prisma.gscSnapshot.groupBy({
        by: ['date'],
        where: { userId, siteId: { in: gscSiteIds }, dimension: 'page', windowDays: 1, date: { gte: days28 } },
        _sum: { clicks: true },
      }),
    ]);
    const sum = clickRows._sum.clicks;
    clicks28d = typeof sum === 'number' ? Math.round(sum) : null;
    keywords = queryRows.filter((r) => (r._sum.clicks ?? 0) > 0).length;
    if (queryRows.length === 0) keywords = null;
    clicksSeries = seriesRows
      .map((row) => ({
        date: row.date.toISOString().slice(0, 10),
        clicks: row._sum.clicks ?? 0,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }
  const gscLastSync = sites
    .map((s) => s.gscLastSyncAt?.getTime() ?? null)
    .filter((t): t is number => t !== null)
    .sort((a, b) => b - a)[0] ?? null;

  // Revenue: verified observed (attributed to scoped articles when scoped;
  // unscoped owners see the full portfolio — members never do).
  // Single-site owner views additionally keep unattributed rows (they belong
  // to the account, and the owner may attribute them later).
  const scoped = onlySite !== null || scopedSites !== null;
  const memberView = scopedSites !== null;
  const scopedArticleIds = scoped ? articles.map((a) => a.id) : null;
  const revenueArticleFilter = !scopedArticleIds
    ? {}
    : memberView
      ? { articleId: { in: scopedArticleIds } }
      : { OR: [{ articleId: { in: scopedArticleIds } }, { articleId: null }] };
  const [revenueRows, clickCount] = await Promise.all([
    prisma.revenueEvent.findMany({
      where: { userId, occurredAt: { gte: days30 }, ...revenueArticleFilter },
      select: { amountCents: true, currency: true },
      take: 5000,
    }),
    prisma.affiliateClick.count({
      where: { userId, createdAt: { gte: days30 }, ...revenueArticleFilter },
    }),
  ]);
  const verifiedByCurrency = new Map<string, number>();
  for (const r of revenueRows) {
    verifiedByCurrency.set(r.currency, (verifiedByCurrency.get(r.currency) ?? 0) + r.amountCents);
  }
  const verifiedTop = [...verifiedByCurrency.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;

  // AI visibility: readiness average (signal) + observed AI-referrer clicks.
  let readinessSum = 0;
  let readinessN = 0;
  for (const a of articles) {
    try {
      const r = assessReadiness({
        title: a.title, content: a.content ?? '', excerpt: a.excerpt,
        updatedAt: a.updatedAt, targetKeyword: a.targetKeyword,
      });
      readinessSum += r.score;
      readinessN++;
    } catch { /* one bad article never breaks the strip */ }
  }
  const aiClicks = await prisma.affiliateClick.findMany({
    where: {
      userId, createdAt: { gte: days90 },
      ...(scopedArticleIds ? { articleId: { in: scopedArticleIds } } : {}),
    },
    select: { referrer: true, articleId: true, campaignId: true },
    take: 20000,
  });
  const referrals = buildAiReferralStats(aiClicks.map((c) => ({ referrer: c.referrer, articleId: c.articleId, campaignId: c.campaignId })), []);

  // Today's Growth Plan: top items, distinct categories first (deterministic).
  const plan: typeof opps = [];
  const seenCats = new Set<string>();
  for (const o of opps) {
    if (plan.length >= 3) break;
    if (!seenCats.has(o.category)) {
      seenCats.add(o.category);
      plan.push(o);
    }
  }
  for (const o of opps) {
    if (plan.length >= 3) break;
    if (!plan.includes(o)) plan.push(o);
  }

  const high = opps.filter((o) => o.priority === 'critical' || o.priority === 'high').length;
  const lastOppUpdate = opps.map((o) => o.lastSeenAt.getTime()).sort((a, b) => b - a)[0] ?? null;

  return NextResponse.json({
    ok: true,
    data: {
      metrics: {
        clicks28d: { value: clicks28d, trust: clicks28d === null ? 'No data' : 'Observed · Search Console' },
        clicksSeries,
        keywords: { value: keywords, trust: keywords === null ? 'No data' : 'Observed · Search Console' },
        verifiedRevenue30d: verifiedTop
          ? { cents: verifiedTop[1], currency: verifiedTop[0], trust: 'Verified' }
          : { cents: null, currency: null, trust: 'No data' },
        affiliateClicks30d: { value: clickCount, trust: 'Observed' },
        aiReadiness: {
          value: readinessN > 0 ? Math.round(readinessSum / readinessN) : null,
          articles: readinessN,
          trust: 'Readiness signal',
        },
        observedAiClicks: { value: referrals.classifiedAiClicks, trust: 'Observed · referrers' },
        openOpportunities: { value: opps.length, high, trust: 'Workspace queue' },
      },
      plan: plan.map((o) => {
        const payload = (o.payload ?? {}) as Record<string, unknown>;
        return {
          opportunityId: o.id,
          title: o.title,
          category: o.category,
          priority: o.priority,
          priorityScore: o.priorityScore,
          impact: o.impact,
          confidence: o.confidence,
          effort: o.effort,
          explanation: o.description,
          actionLabel: typeof payload['actionLabel'] === 'string' ? payload['actionLabel'] : o.actionType,
          actionType: o.actionType,
          targetKind: o.targetKind,
          targetId: o.targetId,
        };
      }),
      freshness: {
        gscLastSyncAt: gscLastSync ? new Date(gscLastSync).toISOString() : null,
        opportunitiesSeenAt: lastOppUpdate ? new Date(lastOppUpdate).toISOString() : null,
        hasGsc: gscSiteIds.length > 0,
        siteCount: sites.length,
      },
    },
  });
}
