import prisma from '@/lib/prisma';
import { assessReadiness } from '@/lib/ai-visibility/readiness';

export interface ClientReportSection {
  title: string;
  lines: string[];
  trust: string;
}

export interface ClientReport {
  generatedAt: string;
  windowDays: number;
  scope: { workspaceName: string; brandName: string | null; clientName: string | null; sites: Array<{ id: string; name: string; url: string }> };
  executiveSummary: string[];
  sections: ClientReportSection[];
  nextActions: Array<{ title: string; why: string; tab: string }>;
}

/**
 * Deterministic client growth report (Phase 11 §22–24). Every number comes
 * from stored rows; trust labels (Verified / Estimated / Readiness signal /
 * Observed) travel with each section. AI may narrate later — it can never
 * change these inputs. No secrets, credentials, or foreign-tenant data.
 */
export async function buildClientReport(input: {
  ownerId: string;
  workspaceName: string;
  brandName: string | null;
  clientName: string | null;
  siteIds: string[];
  windowDays?: number;
}): Promise<ClientReport> {
  const windowDays = Math.min(Math.max(input.windowDays ?? 28, 7), 90);
  const since = new Date(Date.now() - windowDays * 86_400_000);
  const { ownerId, siteIds } = input;

  const sites = await prisma.connectedSite.findMany({
    where: { id: { in: siteIds }, userId: ownerId },
    select: { id: true, name: true, url: true, gscProperty: true, gscLastSyncAt: true },
  });

  const [clickAgg, queryRows, opps, articles, campaigns, clickCount, revenues, comps, aiGaps] = await Promise.all([
    siteIds.length > 0 ? prisma.gscSnapshot.aggregate({
      where: { userId: ownerId, siteId: { in: siteIds }, dimension: 'page', windowDays: 1, date: { gte: since } },
      _sum: { clicks: true, impressions: true },
    }) : { _sum: { clicks: null, impressions: null } },
    siteIds.length > 0 ? prisma.gscSnapshot.groupBy({
      by: ['key'],
      where: { userId: ownerId, siteId: { in: siteIds }, dimension: 'query', windowDays: 1, date: { gte: since } },
      _sum: { clicks: true },
    }) : [],
    prisma.growthOpportunity.findMany({
      where: { userId: ownerId, OR: [{ siteId: { in: siteIds } }, { siteId: null }], status: { in: ['NEW', 'SEEN', 'IN_PROGRESS'] } },
      orderBy: { priorityScore: 'desc' },
      take: 10,
      select: { title: true, category: true, priority: true, priorityScore: true, effort: true, description: true },
    }),
    siteIds.length > 0 ? prisma.article.groupBy({
      by: ['status'], where: { userId: ownerId, siteId: { in: siteIds } }, _count: { id: true },
    }) : [],
    prisma.affiliateCampaign.findMany({
      where: { userId: ownerId, isActive: true },
      select: { name: true, productName: true },
      take: 20,
    }),
    prisma.affiliateClick.count({ where: { userId: ownerId, createdAt: { gte: since } } }),
    prisma.revenueEvent.findMany({
      where: { userId: ownerId, occurredAt: { gte: since } },
      select: { currency: true, amountCents: true },
      take: 5000,
    }),
    prisma.competitor.findMany({
      where: { userId: ownerId, siteId: { in: siteIds } },
      select: { domain: true, lastAnalyzedAt: true },
      take: 20,
    }),
    prisma.growthOpportunity.count({
      where: { userId: ownerId, category: 'ai-visibility', status: { in: ['NEW', 'SEEN', 'IN_PROGRESS'] } },
    }),
  ]);

  const clicks = clickAgg._sum.clicks ?? 0;
  const impressions = clickAgg._sum.impressions ?? 0;
  const rankingKeywords = queryRows.filter((r) => (r._sum.clicks ?? 0) > 0).length;
  const byStatus: Record<string, number> = {};
  for (const a of articles) byStatus[a.status] = a._count.id;

  const perCurrency = new Map<string, number>();
  for (const r of revenues) perCurrency.set(r.currency, (perCurrency.get(r.currency) ?? 0) + r.amountCents);

  // Readiness average (signal) over published articles in scope.
  const published = siteIds.length > 0 ? await prisma.article.findMany({
    where: { userId: ownerId, siteId: { in: siteIds }, status: 'PUBLISHED' },
    select: { title: true, content: true, excerpt: true, updatedAt: true, targetKeyword: true },
    orderBy: { updatedAt: 'desc' },
    take: 60,
  }) : [];
  let rSum = 0;
  let rN = 0;
  for (const a of published) {
    try {
      rSum += assessReadiness({
        title: a.title, content: a.content ?? '', excerpt: a.excerpt,
        updatedAt: a.updatedAt, targetKeyword: a.targetKeyword,
      }).score;
      rN++;
    } catch { /* skip */ }
  }

  const sections: ClientReportSection[] = [
    {
      title: 'Organic performance',
      lines: [
        `${clicks.toLocaleString()} clicks, ${impressions.toLocaleString()} impressions (${windowDays}d).`,
        `${rankingKeywords.toLocaleString()} ranking keywords earned clicks.`,
      ],
      trust: sites.some((s) => s.gscProperty) ? 'Observed · Search Console' : 'No data — connect Search Console',
    },
    {
      title: 'Top growth opportunities',
      lines: opps.length === 0
        ? ['No open opportunities — the queue is clear.']
        : opps.slice(0, 5).map((o) => `${o.title} (${o.priority}, ${o.effort} effort)`),
      trust: 'Workspace queue · deterministic priority',
    },
    {
      title: 'Content performance',
      lines: [
        `${byStatus['PUBLISHED'] ?? 0} published · ${byStatus['DRAFT'] ?? 0} drafts.`,
      ],
      trust: 'Observed · content store',
    },
    {
      title: 'Competitor movements',
      lines: comps.length === 0
        ? ['No competitors tracked in scope.']
        : comps.slice(0, 5).map((c) => `${c.domain}${c.lastAnalyzedAt ? ` — analyzed ${c.lastAnalyzedAt.toISOString().slice(0, 10)}` : ' — not yet analyzed'}`),
      trust: 'Observed · stored evidence only',
    },
    {
      title: 'AI visibility readiness',
      lines: [
        rN > 0 ? `Average readiness ${Math.round(rSum / rN)}/100 across ${rN} articles.` : 'No published articles to assess.',
        `${aiGaps} open citation gaps in the queue.`,
      ],
      trust: 'Readiness signal — not observed AI citations',
    },
    {
      title: 'Monetization',
      lines: [
        `${campaigns.length} active campaigns${campaigns.length > 0 ? `: ${campaigns.slice(0, 3).map((c) => c.productName).join(', ')}` : ''}.`,
        `${clickCount.toLocaleString()} affiliate clicks (${windowDays}d).`,
      ],
      trust: 'Observed · click tracking',
    },
    {
      title: 'Verified revenue',
      lines: perCurrency.size === 0
        ? ['No verified revenue in window.']
        : [...perCurrency.entries()].map(([c, cents]) => `${(cents / 100).toFixed(2)} ${c} verified (${windowDays}d).`),
      trust: 'Verified — never estimated here',
    },
  ];

  const executiveSummary = [
    `${sites.length} site(s) in scope, ${windowDays}-day window ending today.`,
    clicks > 0
      ? `${clicks.toLocaleString()} organic clicks across ${rankingKeywords.toLocaleString()} keywords.`
      : 'No observed search traffic yet — connect Search Console and publish.',
    perCurrency.size > 0
      ? [...perCurrency.entries()].map(([c, cents]) => `${(cents / 100).toFixed(2)} ${c}`).join(' + ') + ' verified revenue.'
      : 'No verified revenue in window.',
    opps.length > 0
      ? `${opps.length} open opportunities, highest: “${opps[0].title}”.`
      : 'Opportunity queue is clear.',
  ];

  return {
    generatedAt: new Date().toISOString(),
    windowDays,
    scope: {
      workspaceName: input.workspaceName,
      brandName: input.brandName,
      clientName: input.clientName,
      sites: sites.map((s) => ({ id: s.id, name: s.name, url: s.url })),
    },
    executiveSummary,
    sections,
    nextActions: opps.slice(0, 3).map((o) => ({
      title: o.title,
      why: o.description.slice(0, 160),
      tab: o.category === 'recovery' ? 'decay' : o.category === 'monetization' ? 'monetization' : o.category === 'competitor' ? 'competitors' : o.category === 'ai-visibility' ? 'ai-visibility' : 'opportunities',
    })),
  };
}
