import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';

const querySchema = z.object({ ref: z.string().max(64).optional() });

/**
 * Activation funnel (Phase 10 §47–48). Fully derived from existing rows —
 * no new tables, no extra tracking. Powers the onboarding checklist and the
 * first-value moment. Optional `?ref=` joins anonymous free-tool funnel
 * events (same random ref the signup page stored) for acquisition context.
 */
export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`growth-activation:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const url = new URL(req.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid query' }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { createdAt: true, subscription: { select: { currentPeriodEnd: true, status: true } } },
  });
  if (!user) {
    return NextResponse.json({ ok: false, error: 'User not found' }, { status: 404 });
  }

  const twoWeeksAgo = new Date(Date.now() - 14 * 86_400_000);
  const [site, gscRows, opp, action, article, published, click, revenue, signals] = await Promise.all([
    prisma.connectedSite.findFirst({ where: { userId }, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
    prisma.gscSnapshot.count({ where: { userId } }),
    prisma.growthOpportunity.findFirst({ where: { userId }, orderBy: { detectedAt: 'asc' }, select: { detectedAt: true } }),
    prisma.opportunityAction.findFirst({
      where: { userId, action: 'EXECUTE' }, orderBy: { createdAt: 'asc' }, select: { createdAt: true },
    }),
    prisma.article.findFirst({ where: { userId }, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
    prisma.article.findFirst({ where: { userId, status: 'PUBLISHED' }, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
    prisma.affiliateClick.findFirst({ where: { userId }, orderBy: { createdAt: 'asc' }, select: { createdAt: true } }),
    prisma.revenueEvent.findFirst({ where: { userId }, orderBy: { occurredAt: 'asc' }, select: { occurredAt: true } }),
    // Retention / churn signals (Phase 12 §29–30): real usage facts only.
    (async () => {
      const [lastAction, lastArticle, lastActivity, openOpps, recentExec, failedRuns, gscErrors] = await Promise.all([
        prisma.opportunityAction.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } }),
        prisma.article.findFirst({ where: { userId }, orderBy: { updatedAt: 'desc' }, select: { updatedAt: true } }),
        prisma.agentActivity.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } }),
        prisma.growthOpportunity.count({ where: { userId, status: { in: ['NEW', 'SEEN', 'IN_PROGRESS'] } } }),
        prisma.opportunityAction.count({ where: { userId, action: 'EXECUTE', createdAt: { gte: twoWeeksAgo } } }),
        prisma.agentActivity.count({
          where: { userId, action: { startsWith: 'autopilot-exec:' }, status: 'failed', createdAt: { gte: twoWeeksAgo } },
        }),
        prisma.connectedSite.count({ where: { userId, gscLastSyncStatus: 'error' } }),
      ]);
      const lastTs = Math.max(
        lastAction?.createdAt.getTime() ?? 0,
        lastArticle?.updatedAt.getTime() ?? 0,
        lastActivity?.createdAt.getTime() ?? 0,
      );
      const lastActivityAt = lastTs > 0 ? new Date(lastTs).toISOString() : null;
      const periodEnd = user.subscription?.currentPeriodEnd?.getTime() ?? null;
      return {
        lastActivityAt,
        inactive14d: lastTs > 0 && lastTs < twoWeeksAgo.getTime(),
        queueIgnored: openOpps > 0 && recentExec === 0,
        openOpportunities: openOpps,
        autopilotFailures14d: failedRuns,
        integrationErrors: gscErrors,
        subscriptionExpiring: periodEnd !== null && periodEnd - Date.now() < 7 * 86_400_000 && periodEnd > Date.now(),
      };
    })(),
  ]);

  const steps = [
    { id: 'signup', label: 'Account created', done: true, at: user.createdAt.toISOString() },
    { id: 'site', label: 'Website connected', done: !!site, at: site?.createdAt.toISOString() ?? null },
    { id: 'gsc', label: 'Search Console data flowing', done: gscRows > 0, at: null as string | null },
    { id: 'opportunity', label: 'First opportunity found', done: !!opp, at: opp?.detectedAt.toISOString() ?? null },
    { id: 'action', label: 'First action executed', done: !!action, at: action?.createdAt.toISOString() ?? null },
    { id: 'article', label: 'First article created', done: !!article, at: article?.createdAt.toISOString() ?? null },
    { id: 'publish', label: 'First article published', done: !!published, at: published?.createdAt.toISOString() ?? null },
    { id: 'click', label: 'First affiliate click', done: !!click, at: click?.createdAt.toISOString() ?? null },
    { id: 'revenue', label: 'First verified revenue', done: !!revenue, at: revenue?.occurredAt.toISOString() ?? null },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done) ?? null;
  // Activation definition (§28): site + real opportunity + real action.
  // Page views never count — only system events.
  const byId = new Map(steps.map((s) => [s.id, s.done]));
  const activated = !!(byId.get('site') && byId.get('opportunity') && byId.get('action'));

  // Acquisition context: anonymous tool events sharing the signup ref.
  let acquisition: { ref: string; views: number; runs: number } | null = null;
  if (parsed.data.ref) {
    try {
      const [views, runs] = await Promise.all([
        prisma.toolEvent.count({ where: { ref: parsed.data.ref, event: 'tool_view' } }),
        prisma.toolEvent.count({ where: { ref: parsed.data.ref, event: { in: ['tool_run', 'result_generated'] } } }),
      ]);
      if (views > 0 || runs > 0) {
        acquisition = { ref: parsed.data.ref, views, runs };
      }
    } catch { /* ToolEvent table missing (older deploy) → no acquisition context */ }
  }

  return NextResponse.json({ ok: true, data: { steps, doneCount, total: steps.length, next, activated, signals, acquisition } });
}
