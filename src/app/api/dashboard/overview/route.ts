import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { getIntegrationHealth } from '@/lib/integrations/health';
import { getGscAccessToken, querySearchAnalytics, aggregateRows, buildPeriodRange } from '@/lib/gsc';

/**
 * Authenticated, tenant-scoped dashboard overview.
 *
 * Every query is filtered by the authenticated user's id — a user can only
 * ever see rows that belong to them. Data is gathered server-side in parallel
 * (Promise.all) and cached for a very short window to keep Core Web Vitals
 * optimal without ever returning stale "trends". No secrets are ever exposed.
 */

const OVERVIEW_CACHE_TTL_MS = 30_000;
const overviewCache = new Map<string, { at: number; payload: unknown }>();

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

interface SiteOverview {
  id: string;
  name: string;
  url: string;
  platform: string;
  isActive: boolean;
  lastSyncAt: string | null;
  seoHealth: number | null;
  scoredCount: number;
  lastPublishedAt: string | null;
  lastPublishedTitle: string | null;
  totalArticles: number;
  publishedArticles: number;
  daysSinceLastPublish: number | null;
  gscProperty: string | null;
}

function daysSince(d: Date | string | null | undefined): number | null {
  if (!d) return null;
  const t = new Date(d).getTime();
  if (Number.isNaN(t)) return null;
  return Math.floor((Date.now() - t) / 86_400_000);
}

async function buildSites(userId: string): Promise<SiteOverview[]> {
  const sites = await prisma.connectedSite.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    include: {
      articles: {
        orderBy: { publishedAt: 'desc' },
        select: { id: true, title: true, publishedAt: true, seoScore: true, status: true, siteId: true },
      },
    },
  });

  return sites.map((site) => {
    const published = site.articles.filter((a) => a.status === 'PUBLISHED');
    const scored = site.articles.filter((a) => typeof a.seoScore === 'number' && a.seoScore > 0);
    const latest = site.articles.find((a) => !!a.publishedAt) || null;
    const avgSeo = scored.length
      ? Math.round(scored.reduce((sum, a) => sum + (a.seoScore || 0), 0) / scored.length)
      : null;
    return {
      id: site.id,
      name: site.name,
      url: site.url,
      platform: site.platform,
      isActive: site.isActive,
      lastSyncAt: site.lastSyncAt ? site.lastSyncAt.toISOString() : null,
      seoHealth: avgSeo,
      scoredCount: scored.length,
      lastPublishedAt: latest?.publishedAt ? latest.publishedAt.toISOString() : null,
      lastPublishedTitle: latest?.title ?? null,
      totalArticles: site.articles.length,
      publishedArticles: published.length,
      daysSinceLastPublish: daysSince(latest?.publishedAt),
      gscProperty: site.gscProperty ?? null,
    };
  });
}

async function buildMonetization(userId: string, days: number) {
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [clicks30d, clicksTotal, trackedLinks, unsafeLinks, byArticle] = await Promise.all([
    prisma.affiliateClick.count({ where: { userId, createdAt: { gte: since } } }),
    prisma.affiliateClick.count({ where: { userId } }),
    prisma.link.count({ where: { userId, affiliate: true, active: true } }),
    prisma.link.count({ where: { userId, affiliate: true, safetyStatus: 'UNSAFE' } }),
    prisma.affiliateClick.groupBy({
      by: ['articleId'],
      where: { userId, createdAt: { gte: since }, articleId: { not: null } },
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 6,
    }),
  ]);

  const articleIds = byArticle.map((b) => b.articleId!).filter(Boolean);
  const articles = articleIds.length
    ? await prisma.article.findMany({ where: { id: { in: articleIds } }, select: { id: true, title: true } })
    : [];
  const titleMap = new Map(articles.map((a) => [a.id, a.title]));

  return {
    // A network is "connected" only when the user has at least one active
    // affiliate Link record. Clicks are real redirect hits; there is no
    // revenue/conversion field, so those are never fabricated.
    connected: trackedLinks > 0,
    clicks30d,
    clicksTotal,
    trackedLinks,
    unsafeLinks,
    topArticles: byArticle.map((b) => ({
      articleId: b.articleId,
      title: titleMap.get(b.articleId || '') || 'Untitled',
      clicks30d: b._count.id,
    })),
  };
}

interface ActionItem {
  id: string;
  severity: 'high' | 'medium' | 'low';
  type: string;
  title: string;
  description: string;
  cta: string;
  href: string;
}

interface InsightItem {
  id: string;
  tone: 'info' | 'warning' | 'success';
  title: string;
  detail: string;
  href?: string;
}

async function buildActionsAndInsights(
  userId: string,
  sites: SiteOverview[],
  credits: number,
): Promise<{ actions: ActionItem[]; insights: InsightItem[] }> {
  const actions: ActionItem[] = [];
  const insights: InsightItem[] = [];

  // --- Credits threshold ---
  const LOW_CREDIT_THRESHOLD = 5;
  if (credits <= LOW_CREDIT_THRESHOLD) {
    actions.push({
      id: 'low-credits',
      severity: credits <= 0 ? 'high' : 'medium',
      type: 'credits',
      title: credits <= 0 ? 'Out of AI credits' : `Low on AI credits (${credits} left)`,
      description:
        credits <= 0
          ? 'You cannot generate new articles until you top up.'
          : 'You can still generate, but fewer than 5 credits remain.',
      cta: 'Add credits',
      href: '/dashboard?tab=billing',
    });
    insights.push({
      id: 'insight-credits',
      tone: 'warning',
      title: `${credits <= 0 ? 'No' : 'Low'} AI credits remaining`,
      detail:
        credits <= 0
          ? 'Generation is paused — add credits to resume the content engine.'
          : `Only ${credits} generation credit(s) remain on your account.`,
      href: '/dashboard?tab=billing',
    });
  }

  // --- Drafts awaiting review / stuck drafts ---
  const drafts = await prisma.article.count({ where: { userId, status: 'DRAFT' } });
  if (drafts > 0) {
    actions.push({
      id: 'drafts',
      severity: 'medium',
      type: 'content',
      title: `${drafts} draft${drafts === 1 ? '' : 's'} awaiting review`,
      description: 'Finish, score, and publish these drafts to grow your content library.',
      cta: 'Review drafts',
      href: '/dashboard?tab=history',
    });
  }

  // --- Scheduled ---
  const scheduled = await prisma.article.count({ where: { userId, status: 'SCHEDULED' } });
  if (scheduled > 0) {
    insights.push({
      id: 'insight-scheduled',
      tone: 'info',
      title: `${scheduled} scheduled article${scheduled === 1 ? '' : 's'}`,
      detail: 'These are queued and will be published on their scheduled date.',
      href: '/dashboard?tab=history',
    });
  }

  // --- Failed publishing / failed agent actions ---
  const failedActions = await prisma.agentActivity.count({
    where: { userId, status: 'failed', createdAt: { gte: new Date(Date.now() - 7 * 86_400_000) } },
  });
  if (failedActions > 0) {
    actions.push({
      id: 'failed-actions',
      severity: 'high',
      type: 'publish',
      title: `${failedActions} failed operation${failedActions === 1 ? '' : 's'} in the last 7 days`,
      description: 'Publishing or SEO-agent actions failed and need attention.',
      cta: 'View activity',
      href: '/dashboard?tab=history',
    });
    insights.push({
      id: 'insight-failed',
      tone: 'warning',
      title: `${failedActions} recent failed operation${failedActions === 1 ? '' : 's'}`,
      detail: 'Check the activity feed for the underlying reason and retry.',
    });
  }

  // --- Sites with no publishing activity in 14 days ---
  for (const site of sites) {
    const d = site.daysSinceLastPublish;
    if (d !== null && d >= 14) {
      actions.push({
        id: `stale-site-${site.id}`,
        severity: 'medium',
        type: 'site',
        title: `"${site.name}" hasn't published in ${d} days`,
        description: 'The automation queue is idle; publish new content or run the SEO agent.',
        cta: 'Open site',
        href: `/dashboard?tab=connected-sites`,
      });
      insights.push({
        id: `insight-stale-${site.id}`,
        tone: 'warning',
        title: `${site.name} is stale`,
        detail: `No new content published in ${d} days — the automation queue is idle for this site.`,
      });
    }
    if (site.totalArticles === 0) {
      actions.push({
        id: `empty-site-${site.id}`,
        severity: 'low',
        type: 'site',
        title: `"${site.name}" has no articles yet`,
        description: 'Generate your first article for this site to start ranking.',
        cta: 'Generate article',
        href: '/dashboard?tab=generate-article',
      });
    }
  }

  // --- High impressions, low CTR (title optimization opportunity) ---
  // performed per-site in the GSC section where data is available.

  return { actions, insights };
}

async function buildArticleAnalytics(userId: string, days: number) {
  const since = new Date(Date.now() - days * 86_400_000);
  const [articles, scored, requiresAttention] = await Promise.all([
    prisma.article.findMany({
      where: { userId, updatedAt: { gte: since } },
      select: { id: true, title: true, status: true, language: true, wordCount: true, seoScore: true, createdAt: true, publishedAt: true, siteId: true },
      orderBy: { updatedAt: 'desc' },
      take: 1000,
    }),
    prisma.article.findMany({
      where: { userId, seoScore: { gte: 0 } },
      select: { seoScore: true },
    }),
    prisma.article.findMany({
      where: { userId, OR: [{ seoScore: { lt: 60 } }, { seoScore: null }] },
      select: { id: true, title: true, seoScore: true, updatedAt: true },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    }),
  ]);

  const statusCounts = { DRAFT: 0, PUBLISHED: 0, SCHEDULED: 0 };
  const langMap = new Map<string, number>();
  const monthly = new Map<string, { articles: number; published: number }>();
  const wordSums: Record<string, { total: number; count: number }> = {};

  for (const a of articles) {
    if (a.status in statusCounts) statusCounts[a.status as keyof typeof statusCounts]++;
    const lang = a.language || 'Unknown';
    langMap.set(lang, (langMap.get(lang) || 0) + 1);
    const month = iso(new Date(a.createdAt)).slice(0, 7);
    const m = monthly.get(month) || { articles: 0, published: 0 };
    m.articles++;
    if (a.status === 'PUBLISHED') m.published++;
    monthly.set(month, m);
    if ((a.wordCount || 0) > 0) {
      const w = wordSums[month] || { total: 0, count: 0 };
      w.total += a.wordCount || 0;
      w.count++;
      wordSums[month] = w;
    }
  }

  const avgSeo = scored.length
    ? Math.round(scored.reduce((sum, a) => sum + (a.seoScore || 0), 0) / scored.length)
    : null;

  const best = articles
    .filter((a) => typeof a.seoScore === 'number' && a.seoScore > 0)
    .sort((a, b) => (b.seoScore || 0) - (a.seoScore || 0))
    .slice(0, 5)
    .map((a) => ({ id: a.id, title: a.title, seoScore: a.seoScore }));

  const worst = articles
    .filter((a) => typeof a.seoScore === 'number' && a.seoScore > 0)
    .sort((a, b) => (a.seoScore || 0) - (b.seoScore || 0))
    .slice(0, 5)
    .map((a) => ({ id: a.id, title: a.title, seoScore: a.seoScore }));

  return {
    articleCount: articles.length,
    statusCounts,
    avgSeo,
    scoredCount: scored.length,
    languages: Array.from(langMap.entries()).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 6),
    monthly: Array.from(monthly.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([month, v]) => ({
      month,
      articles: v.articles,
      published: v.published,
      avgWords: wordSums[month] && wordSums[month].count ? Math.round(wordSums[month].total / wordSums[month].count) : 0,
    })),
    best,
    worst,
    requiresAttention: requiresAttention.map((a) => ({
      id: a.id,
      title: a.title,
      seoScore: a.seoScore,
      updatedAt: a.updatedAt.toISOString(),
    })),
  };
}

async function buildAiUsage(userId: string, days: number) {
  const since = new Date(Date.now() - days * 86_400_000);

  const [totals, byModel, recent] = await Promise.all([
    prisma.aiUsage.aggregate({
      where: { userId, createdAt: { gte: since } },
      _count: true,
      _sum: { outputChars: true, creditsCharged: true, durationMs: true },
    }),
    prisma.aiUsage.groupBy({
      by: ['model'],
      where: { userId, createdAt: { gte: since } },
      _count: { id: true },
      _sum: { outputChars: true, creditsCharged: true },
      orderBy: { _count: { id: 'desc' } },
      take: 8,
    }),
    prisma.aiUsage.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 8,
      select: { id: true, operation: true, model: true, success: true, creditsCharged: true, requestedChars: true, outputChars: true, durationMs: true, createdAt: true, errorCode: true },
    }),
  ]);

  const failed = await prisma.aiUsage.count({ where: { userId, createdAt: { gte: since }, success: false } });

  return {
    operations: totals._count,
    outputChars: totals._sum.outputChars ?? 0,
    creditsConsumed: totals._sum.creditsCharged ?? 0,
    durationMs: totals._sum.durationMs ?? 0,
    failed,
    byModel: byModel.map((m) => ({
      model: m.model ?? 'unknown',
      operations: m._count.id,
      outputChars: m._sum.outputChars ?? 0,
      credits: m._sum.creditsCharged ?? 0,
    })),
    recent: recent.map((r) => ({
      id: r.id,
      operation: r.operation,
      model: r.model,
      success: r.success,
      creditsCharged: r.creditsCharged,
      outputChars: r.outputChars,
      durationMs: r.durationMs,
      createdAt: r.createdAt.toISOString(),
      errorCode: r.errorCode,
    })),
  };
}

async function buildActivity(userId: string) {
  const activities = await prisma.agentActivity.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 12,
    select: { id: true, agent: true, action: true, status: true, targetLabel: true, reason: true, error: true, createdAt: true },
  });
  const pendingCount = await prisma.agentActivity.count({ where: { userId, status: 'pending_approval' } });
  return {
    pendingCount,
    activities: activities.map((a) => ({
      id: a.id,
      agent: a.agent,
      action: a.action,
      status: a.status,
      targetLabel: a.targetLabel,
      reason: a.reason,
      error: a.error,
      createdAt: a.createdAt.toISOString(),
    })),
  };
}

async function buildGsc(userId: string, sites: SiteOverview[], days: number, insights: InsightItem[]) {
  const bound = sites.find((s) => s.isActive && s.gscProperty);
  if (!bound) {
    return {
      connected: false,
      reason: 'not_connected',
      totalSitesBound: 0,
      site: null,
      period: null,
      totals: null,
      topPages: [],
      topQueries: [],
    };
  }

  const access = await getGscAccessToken(userId);
  if (!access.ok) {
    return { connected: false, reason: access.reason, totalSitesBound: sites.filter((s) => s.gscProperty).length, site: null, period: null, totals: null, topPages: [], topQueries: [] };
  }

  const range = buildPeriodRange(days);
  try {
    const [pageCurrent, queryCurrent, pagePrevious] = await Promise.all([
      querySearchAnalytics(access.accessToken, bound.gscProperty!, {
        startDate: range.current.startDate,
        endDate: range.current.endDate,
        dimensions: ['page'],
        rowLimit: 20,
      }),
      querySearchAnalytics(access.accessToken, bound.gscProperty!, {
        startDate: range.current.startDate,
        endDate: range.current.endDate,
        dimensions: ['query'],
        rowLimit: 30,
      }),
      querySearchAnalytics(access.accessToken, bound.gscProperty!, {
        startDate: range.previous.startDate,
        endDate: range.previous.endDate,
        dimensions: ['page'],
        rowLimit: 20,
      }),
    ]);

    const totals = aggregateRows(pageCurrent);
    const prev = aggregateRows(pagePrevious);

    const queriesWithCtr = queryCurrent
      .filter((r) => r.impressions >= 100)
      .map((r) => ({
        key: r.keys[0] || '',
        clicks: r.clicks,
        impressions: r.impressions,
        ctr: r.clicks / r.impressions,
        position: Math.round(r.position * 10) / 10,
      }))
      .sort((a, b) => b.impressions - a.impressions)
      .slice(0, 10);

    // Rule: high impressions, low CTR -> title optimization opportunity.
    const ctrOpportunities = queriesWithCtr.filter((q) => q.impressions >= 200 && q.ctr < 0.02).slice(0, 3);
    if (ctrOpportunities.length > 0) {
      insights.push({
        id: 'insight-ctr',
        tone: 'info',
        title: `${ctrOpportunities.length} query(ies) with high impressions but low CTR`,
        detail: 'Potential title/meta optimization needed to convert impressions into clicks.',
        href: '/dashboard?tab=opportunities',
      });
    }

    return {
      connected: true,
      totalSitesBound: sites.filter((s) => s.gscProperty).length,
      site: { id: bound.id, name: bound.name, url: bound.url, gscProperty: bound.gscProperty },
      period: range.current,
      comparisonPeriod: range.previous,
      totals: {
        current: {
          clicks: totals.clicks,
          impressions: totals.impressions,
          ctr: Math.round(totals.ctr * 10000) / 100,
          position: Math.round(totals.position * 10) / 10,
        },
        previous: {
          clicks: prev.clicks,
          impressions: prev.impressions,
          ctr: Math.round(prev.ctr * 10000) / 100,
          position: Math.round(prev.position * 10) / 10,
        },
      },
      topPages: pageCurrent.map((r) => ({ key: r.keys[0] || '', clicks: r.clicks, impressions: r.impressions, ctr: Math.round(r.ctr * 10000) / 100, position: Math.round(r.position * 10) / 10 })).slice(0, 8),
      topQueries: queriesWithCtr,
    };
  } catch (err) {
    return {
      connected: false,
      reason: 'error',
      error: 'Live Search Console query failed. Reconnect and try again.',
      totalSitesBound: sites.filter((s) => s.gscProperty).length,
      site: { id: bound.id, name: bound.name, url: bound.url, gscProperty: bound.gscProperty },
      period: null,
      totals: null,
      topPages: [],
      topQueries: [],
    };
  }
}

export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }

  const rl = await checkRateLimit(`dashboard-overview:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }

  try {
    const cacheKey = userId;
    const cached = overviewCache.get(cacheKey);
    if (cached && Date.now() - cached.at < OVERVIEW_CACHE_TTL_MS) {
      return NextResponse.json(cached.payload);
    }

    const rawDays = Number(new URL(req.url).searchParams.get('days') || 30);
    const usedDays = clamp(rawDays, 7, 90);

    const [user, sites, articleAnalytics, aiUsage, activity, integrationHealth, affiliate, monetization] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, credits: true, totalCreditsUsed: true, freeCreditsUsed: true, email: true, name: true },
      }),
      buildSites(userId),
      buildArticleAnalytics(userId, usedDays),
      buildAiUsage(userId, 30),
      buildActivity(userId),
      getIntegrationHealth(userId, { withNetwork: false }),
      prisma.affiliateClick.count({ where: { userId, createdAt: { gte: new Date(Date.now() - 30 * 86_400_000) } } }),
      buildMonetization(userId, usedDays),
    ]);

    if (!user) {
      return NextResponse.json({ ok: false, error: 'User not found' }, { status: 404 });
    }

    const credits = user.credits ?? 0;
    const { actions, insights } = await buildActionsAndInsights(userId, sites, credits);
    const gsc = await buildGsc(userId, sites, usedDays, insights);

    const combinedInsights = insights
      .slice(0, 8)
      .sort((a, b) => (a.tone === 'warning' ? -1 : b.tone === 'warning' ? 1 : 0));

    const activeSites = sites.filter((s) => s.isActive);
    const publishedFromAnalytics = articleAnalytics.statusCounts.PUBLISHED;

    const summary = {
      userName: user.name || null,
      activeSites: activeSites.length,
      totalSites: sites.length,
      generatedArticles: articleAnalytics.articleCount,
      publishedArticles: publishedFromAnalytics,
      requiresAttentionCount: articleAnalytics.requiresAttention.length,
      avgSeo: articleAnalytics.avgSeo!,
      scoredCount: articleAnalytics.scoredCount,
      credits,
      totalCreditsUsed: user.totalCreditsUsed ?? 0,
      affiliateClicks30d: affiliate,
      pendingApprovals: activity.pendingCount,
    };

    const payload = {
      ok: true,
      fetchedAt: new Date().toISOString(),
      summary,
      sites,
      articleAnalytics,
      aiUsage,
      activity,
      integrationHealth,
      gsc,
      monetization,
      actions,
      insights: combinedInsights,
    };

    overviewCache.set(cacheKey, { at: Date.now(), payload });
    return NextResponse.json(payload);
  } catch (error) {
    console.error('dashboard overview error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to load dashboard overview' }, { status: 500 });
  }
}

function clamp(n: number, min: number, max: number): number {
  if (Number.isNaN(n)) return min;
  if (n > max) return max;
  if (n < min) return min;
  return n;
}
