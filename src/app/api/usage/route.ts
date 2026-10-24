import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { entitlementFor } from '@/lib/entitlements';

/**
 * Usage center (Phase 11 §14). Real counters only — credits ledger,
 * plan limits, tracked rows, sync health, autopilot runs, generation
 * usage. No provider secrets, no implementation internals.
 */
export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`usage:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }

  const ent = await entitlementFor(userId);
  const monthAgo = new Date(Date.now() - 30 * 86_400_000);

  const [
    user, siteCount, oppCounts, gscRows, gscLastSync, aiUsage30d, autopilotRuns,
    articlesGenerated, publishCount,
  ] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { credits: true, totalCreditsUsed: true } }),
    prisma.connectedSite.count({ where: { userId } }),
    prisma.growthOpportunity.groupBy({
      by: ['status'], where: { userId }, _count: { id: true },
    }),
    prisma.gscSnapshot.count({ where: { userId } }),
    prisma.connectedSite.findFirst({
      where: { userId, gscLastSyncAt: { not: null } },
      orderBy: { gscLastSyncAt: 'desc' },
      select: { gscLastSyncAt: true, gscLastSyncStatus: true },
    }),
    prisma.aiUsage.findMany({
      where: { userId, createdAt: { gte: monthAgo } },
      select: { operation: true, success: true, creditsCharged: true },
      take: 5000,
    }),
    prisma.agentActivity.count({
      where: { userId, action: 'autopilot-run-finished', createdAt: { gte: monthAgo } },
    }),
    prisma.article.count({ where: { userId, createdAt: { gte: monthAgo } } }),
    prisma.article.count({ where: { userId, status: 'PUBLISHED' } }),
  ]);

  const oppByStatus: Record<string, number> = {};
  for (const g of oppCounts) oppByStatus[g.status] = g._count.id;

  const aiByOp = new Map<string, { calls: number; failed: number; credits: number }>();
  for (const row of aiUsage30d) {
    const e = aiByOp.get(row.operation) ?? { calls: 0, failed: 0, credits: 0 };
    e.calls++;
    if (!row.success) e.failed++;
    e.credits += row.creditsCharged;
    aiByOp.set(row.operation, e);
  }

  return NextResponse.json({
    ok: true,
    data: {
      plan: {
        id: ent.planId, name: ent.planName, suspended: ent.suspended,
        creditsPerMonth: ent.creditsPerMonth, maxSites: ent.maxSites,
      },
      credits: {
        balance: user?.credits ?? 0,
        lifetimeUsed: user?.totalCreditsUsed ?? 0,
        note: 'Credits power article generation. Cached AI wording never charges.',
      },
      sites: { used: siteCount, limit: ent.maxSites },
      opportunities: {
        open: (oppByStatus['NEW'] ?? 0) + (oppByStatus['SEEN'] ?? 0) + (oppByStatus['IN_PROGRESS'] ?? 0),
        byStatus: oppByStatus,
      },
      gsc: {
        snapshotRows: gscRows,
        lastSyncAt: gscLastSync?.gscLastSyncAt?.toISOString() ?? null,
        lastStatus: gscLastSync?.gscLastSyncStatus ?? 'never',
      },
      aiUsage30d: [...aiByOp.entries()].map(([operation, v]) => ({ operation, ...v })),
      autopilotRuns30d: autopilotRuns,
      content: { generated30d: articlesGenerated, publishedTotal: publishCount },
      serp: {
        note: 'SERP collection runs through bounded provider calls during competitor analysis and keyword scoring.',
      },
    },
  });
}
