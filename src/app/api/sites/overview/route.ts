import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { assessReadiness } from '@/lib/ai-visibility/readiness';
import { listMyWorkspaces } from '@/lib/agency/access';

export type HealthState = 'healthy' | 'attention' | 'limited' | 'disconnected';

export interface AreaHealth { state: HealthState; detail: string }

function daysSince(d: Date | null): number | null {
  if (!d) return null;
  return Math.max(0, Math.round((Date.now() - d.getTime()) / 86_400_000));
}

/**
 * Cross-site overview (Phase 11 §4–5): per-site health across 8 areas plus
 * portfolio totals. Every state derives from existing rows — no invented
 * scores. Revenue is totaled per currency, never converted or merged.
 */
export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`sites-overview:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }

  const workspaces = await listMyWorkspaces(userId).catch(() => []);
  const workspaceIds = workspaces.map((w) => w.id);
  const sites = await prisma.connectedSite.findMany({
    where: {
      OR: [
        { userId },
        ...(workspaceIds.length > 0 ? [{ workspaceId: { in: workspaceIds } } as const] : []),
      ],
    },
    select: {
      id: true, userId: true, name: true, url: true, platform: true,
      isActive: true, lastSyncAt: true, apiKey: true, username: true,
      gscProperty: true, gscLastSyncAt: true, gscLastSyncStatus: true, gscLastError: true,
      automationLevel: true, agentPermissions: true,
      workspaceId: true, clientId: true,
      client: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: 'asc' },
    take: 100,
  });

  const siteIds = sites.map((s) => s.id);
  const ownerIds = [...new Set(sites.map((s) => s.userId))];
  // Member hardening: other owners' personal (site-less/global) rows are
  // never visible. Their workspace-site rows are; mine are unrestricted.
  const otherOwners = ownerIds.filter((id) => id !== userId);
  const since90 = new Date(Date.now() - 90 * 86_400_000);

  const [articles, opps, allRevenues, myClicks, otherClicks, competitors, execRuns] = await Promise.all([
    siteIds.length > 0 ? prisma.article.findMany({
      where: { siteId: { in: siteIds } },
      select: { id: true, siteId: true, status: true, updatedAt: true, content: true, title: true, excerpt: true, targetKeyword: true },
      take: 5000,
    }) : [],
    ownerIds.length > 0 ? prisma.growthOpportunity.findMany({
      where: {
        OR: [
          { userId },
          ...otherOwners.map((o) => ({ userId: o, siteId: { in: siteIds } })),
        ],
        status: { in: ['NEW', 'SEEN', 'IN_PROGRESS'] },
      },
      select: { siteId: true, priority: true, priorityScore: true, category: true },
      take: 5000,
    }) : [],
    ownerIds.length > 0 ? prisma.revenueEvent.findMany({
      where: { userId: { in: ownerIds }, occurredAt: { gte: since90 } },
      select: { userId: true, currency: true, amountCents: true, articleId: true },
      take: 20000,
    }) : [],
    prisma.affiliateClick.count({
      where: { userId, createdAt: { gte: since90 } },
    }),
    otherOwners.length > 0 ? prisma.affiliateClick.findMany({
      where: { userId: { in: otherOwners }, createdAt: { gte: since90 } },
      select: { articleId: true },
      take: 20000,
    }) : [],
    ownerIds.length > 0 ? prisma.competitor.findMany({
      where: { userId: { in: ownerIds }, siteId: { in: siteIds } },
      select: { id: true, siteId: true, lastAnalyzedAt: true },
      take: 1000,
    }) : [],
    ownerIds.length > 0 ? prisma.agentActivity.findMany({
      where: { userId: { in: ownerIds }, action: 'autopilot-run-finished', createdAt: { gte: since90 } },
      select: { userId: true, siteId: true, status: true },
      take: 1000,
    }) : [],
  ]);

  // Attribute other owners' rows to visible sites only (client separation).
  const visibleArticleIds = new Set(articles.map((a) => a.id));
  const revenues = allRevenues.filter((r) =>
    r.userId === userId || (r.articleId !== null && visibleArticleIds.has(r.articleId)),
  );
  const clicks = myClicks + otherClicks.filter((c) => c.articleId !== null && visibleArticleIds.has(c.articleId)).length;
  const runs = execRuns.filter((r) =>
    r.userId === userId || (r.siteId !== null && siteIds.includes(r.siteId)),
  );
  const compIds = new Set(competitors.map((c) => c.id));
  const insights = compIds.size > 0
    ? await prisma.competitorInsight.count({ where: { competitorId: { in: [...compIds] } } })
    : 0;

  const bySite = <T,>(rows: Array<T & { siteId: string | null }>) => {
    const map = new Map<string, Array<T & { siteId: string | null }>>();
    for (const r of rows) {
      if (!r.siteId) continue;
      const list = map.get(r.siteId) ?? [];
      list.push(r);
      map.set(r.siteId, list);
    }
    return map;
  };
  const articlesBySite = bySite(articles);
  const oppsBySite = bySite(opps.map((o) => ({ ...o, siteId: o.siteId as string | null })));
  const compBySite = bySite(competitors);
  const runsBySite = bySite(runs);

  const perCurrency = new Map<string, number>();
  for (const r of revenues) perCurrency.set(r.currency, (perCurrency.get(r.currency) ?? 0) + r.amountCents);

  const siteCards = sites.map((s) => {
    const arts = articlesBySite.get(s.id) ?? [];
    const siteOpps = oppsBySite.get(s.id) ?? [];
    const comps = compBySite.get(s.id) ?? [];
    const runs = runsBySite.get(s.id) ?? [];

    // GSC
    let gsc: AreaHealth;
    if (!s.gscProperty) {
      gsc = { state: 'disconnected', detail: 'No Search Console property bound' };
    } else if (s.gscLastSyncStatus === 'error') {
      gsc = { state: 'attention', detail: `Last sync failed${s.gscLastError ? `: ${s.gscLastError.slice(0, 80)}` : ''}` };
    } else if (!s.gscLastSyncAt || (daysSince(s.gscLastSyncAt) ?? 99) > 2) {
      gsc = { state: 'limited', detail: s.gscLastSyncAt ? `Last synced ${daysSince(s.gscLastSyncAt)}d ago` : 'Never synced' };
    } else {
      gsc = { state: 'healthy', detail: `Synced ${daysSince(s.gscLastSyncAt) === 0 ? 'today' : `${daysSince(s.gscLastSyncAt)}d ago`}` };
    }

    // Content
    const published = arts.filter((a) => a.status === 'PUBLISHED');
    const stale = published.filter((a) => (daysSince(a.updatedAt) ?? 0) >= 90).length;
    const content: AreaHealth = arts.length === 0
      ? { state: 'limited', detail: 'No articles yet' }
      : stale > 0
        ? { state: 'attention', detail: `${stale} of ${published.length} published untouched 90d+` }
        : { state: 'healthy', detail: `${published.length} published, all touched <90d` };

    // Publishing
    const hasCreds = !!(s.apiKey || s.platform === 'Webhook' || s.platform === 'Custom' || s.platform === 'Blogger');
    const publishing: AreaHealth = !s.isActive
      ? { state: 'disconnected', detail: 'Site deactivated' }
      : hasCreds
        ? { state: 'healthy', detail: `${s.platform} destination ready` }
        : { state: 'attention', detail: `${s.platform} missing credentials` };

    // Monetization (portfolio-level signals; per-site article links unknown here)
    const monetization: AreaHealth = clicks === 0
      ? { state: 'limited', detail: 'No affiliate clicks (90d)' }
      : { state: 'healthy', detail: `${clicks.toLocaleString()} clicks tracked (90d, portfolio)` };

    // AI visibility (readiness average over this site's published articles)
    let aiVisibility: AreaHealth;
    if (published.length === 0) {
      aiVisibility = { state: 'limited', detail: 'No published articles to assess' };
    } else {
      let sum = 0;
      let n = 0;
      for (const a of published.slice(0, 60)) {
        try {
          sum += assessReadiness({
            title: a.title, content: a.content ?? '', excerpt: a.excerpt,
            updatedAt: a.updatedAt, targetKeyword: a.targetKeyword,
          }).score;
          n++;
        } catch { /* skip */ }
      }
      const avg = n > 0 ? Math.round(sum / n) : null;
      aiVisibility = avg === null
        ? { state: 'limited', detail: 'Could not assess' }
        : avg >= 55
          ? { state: 'healthy', detail: `Readiness ${avg}/100 (signal, ${n} articles)` }
          : { state: 'attention', detail: `Readiness ${avg}/100 (signal, ${n} articles)` };
    }

    // Competitors
    const freshComp = comps.filter((c) => (daysSince(c.lastAnalyzedAt) ?? 99) <= 30).length;
    const competitorsHealth: AreaHealth = comps.length === 0
      ? { state: 'limited', detail: 'No competitors tracked' }
      : freshComp === 0
        ? { state: 'attention', detail: `${comps.length} tracked, none analyzed in 30d` }
        : { state: 'healthy', detail: `${freshComp}/${comps.length} analyzed in 30d` };

    // Autopilot
    const perms = (s.agentPermissions ?? {}) as Record<string, unknown>;
    const autopilot: AreaHealth = perms['paused'] === true
      ? { state: 'attention', detail: `Paused (${typeof perms['pauseReason'] === 'string' ? perms['pauseReason'] : 'no reason'})` }
      : s.automationLevel === 'assist'
        ? { state: 'limited', detail: 'Manual mode (recommend only)' }
        : { state: 'healthy', detail: `Level: ${s.automationLevel}${perms['growth'] === true ? ' + growth' : ''}` };

    // Revenue (portfolio-verified; per-site attribution where article links exist)
    const revenue: AreaHealth = revenues.length === 0
      ? { state: 'limited', detail: 'No verified revenue (90d)' }
      : {
        state: 'healthy',
        detail: [...perCurrency.entries()].map(([c, cents]) => `${(cents / 100).toFixed(0)} ${c}`).join(' + ') + ' verified (90d)',
      };

    const areas = { gsc, content, publishing, monetization, aiVisibility, competitors: competitorsHealth, autopilot, revenue };
    const attention = Object.values(areas).filter((a) => a.state === 'attention').length;
    const high = siteOpps.filter((o) => o.priority === 'critical' || o.priority === 'high').length;

    return {
      id: s.id, name: s.name, url: s.url, platform: s.platform, isActive: s.isActive,
      workspaceId: s.workspaceId, client: s.client,
      lastSyncAt: s.lastSyncAt?.toISOString() ?? null,
      areas, attentionCount: attention,
      openOpportunities: siteOpps.length, highPriority: high,
      autopilotRuns90d: runs.length,
    };
  });

  const totals = {
    sites: sites.length,
    healthy: siteCards.filter((c) => c.attentionCount === 0).length,
    needingAttention: siteCards.filter((c) => c.attentionCount > 0).length,
    openOpportunities: opps.length,
    highPriority: opps.filter((o) => o.priority === 'critical' || o.priority === 'high').length,
    revenueByCurrency: [...perCurrency.entries()].map(([currency, cents]) => ({ currency, cents })),
    affiliateClicks90d: clicks,
    autopilotRuns90d: runs.length,
    competitorInsights: insights,
  };

  return NextResponse.json({ ok: true, data: { sites: siteCards, totals } });
}
