import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';

const querySchema = z.object({
  siteId: z.string().min(1).max(64).optional(),
  status: z.enum(['pending_approval', 'success', 'partial', 'failed', 'blocked', 'approved', 'all']).optional().default('all'),
  take: z.coerce.number().int().min(1).max(100).optional().default(30),
});

/**
 * Autopilot activity feed: executions, proposals, and run markers.
 * Filtered to autopilot/agent actions — the general feed stays at
 * /api/activity. Tenant-isolated like everything else.
 */
export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`autopilot:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const url = new URL(req.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid query' }, { status: 400 });
  }
  const { siteId, status, take } = parsed.data;
  const rows = await prisma.agentActivity.findMany({
    where: {
      userId,
      ...(siteId ? { siteId } : {}),
      ...(status === 'all' ? {} : { status }),
      OR: [
        { action: { startsWith: 'autopilot-' } },
        { action: { startsWith: 'agent-run-' } },
      ],
    },
    orderBy: { createdAt: 'desc' },
    take,
    select: {
      id: true, siteId: true, agent: true, action: true, status: true,
      targetLabel: true, reason: true, createdAt: true, decidedAt: true,
      payload: true, afterState: true, error: true, executionId: true,
    },
  });
  return NextResponse.json({ ok: true, data: { items: rows } });
}
