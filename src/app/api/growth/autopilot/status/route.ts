import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import {
  resolveSitePolicy, countAutoActionsToday, consecutiveFailures, DEFAULTS,
} from '@/lib/autopilot/policy';
import { outcomeHistory } from '@/lib/autopilot/report';

const querySchema = z.object({ siteId: z.string().min(1).max(64) });

/**
 * Autopilot status for one site: level/mode, pause + circuit state, today's
 * automatic-action count vs limit, pending approvals, recent autopilot
 * activity, and the outcome history behind "Top actions".
 */
export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`autopilot-status:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const url = new URL(req.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid query' }, { status: 400 });
  }
  const policy = await resolveSitePolicy(userId, parsed.data.siteId);
  if (!policy) {
    return NextResponse.json({ ok: false, error: 'Site not found' }, { status: 404 });
  }
  const [autoToday, failures, pending, recent, outcomes] = await Promise.all([
    countAutoActionsToday(userId, policy.siteId),
    consecutiveFailures(userId, policy.siteId),
    prisma.agentActivity.findMany({
      where: { userId, siteId: policy.siteId, status: 'pending_approval' },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: {
        id: true, action: true, targetLabel: true, reason: true, createdAt: true,
        payload: true, executionId: true,
      },
    }),
    prisma.agentActivity.findMany({
      where: {
        userId,
        siteId: policy.siteId,
        OR: [
          { action: { startsWith: 'autopilot-' } },
          { action: { startsWith: 'agent-run-' } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { id: true, action: true, status: true, targetLabel: true, reason: true, createdAt: true, error: true },
    }),
    outcomeHistory(userId, { sinceDays: 90, limit: 2000 }),
  ]);

  return NextResponse.json({
    ok: true,
    data: {
      policy: {
        siteId: policy.siteId,
        siteName: policy.siteName,
        level: policy.level,
        mode: policy.mode,
        paused: policy.paused,
        pauseReason: policy.pauseReason,
        allowCategories: policy.allowCategories,
        blockedActions: policy.blockedActions,
        autoActions: policy.autoActions,
        requireApproval: policy.requireApproval,
        dailyActionLimit: policy.dailyActionLimit,
        maxActionsPerRun: policy.maxActionsPerRun,
        maxContentModsPerRun: policy.maxContentModsPerRun,
        maxAiCallsPerRun: policy.maxAiCallsPerRun,
        quietHours: policy.quietHours,
      },
      circuit: {
        open: failures >= DEFAULTS.circuitBreakerFailures,
        consecutiveFailures: failures,
        threshold: DEFAULTS.circuitBreakerFailures,
      },
      today: { automaticActions: autoToday, limit: policy.dailyActionLimit },
      pendingApprovals: pending,
      recent,
      topActions: outcomes.slice(0, 8),
      guardrails: [
        'HIGH-risk actions never execute automatically.',
        'Delete-content is never automatic and never grantable.',
        'Publish always requires human approval (Phase 9: approval routes to the existing flow).',
        'Every content write is versioned before mutation and verified after.',
      ],
    },
  });
}
