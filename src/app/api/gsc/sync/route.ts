import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { syncSiteSnapshots, SYNC_WINDOWS, GscSyncError } from '@/lib/gsc-sync';

/**
 * Manual GSC snapshot sync (per user, per site) + sync status reads.
 *
 * POST = SYNC (writes snapshots; strict hourly budget per user).
 * GET  = STATUS (reads ConnectedSite sync fields + counts; never calls GSC).
 * Dashboard and detectors read snapshots; only these endpoints sync.
 */

const MANUAL_SYNC_BUDGET = { windowMs: 3_600_000, maxRequests: 5 };

const postSchema = z.object({
  siteId: z.string().min(1).max(64),
  windowDays: z.union([z.literal(7), z.literal(28)]).optional().default(28),
  force: z.boolean().optional().default(false),
});

const getSchema = z.object({
  siteId: z.string().max(64).optional(),
});

export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`gsc-sync:${userId}`, MANUAL_SYNC_BUDGET);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Sync budget exhausted — at most 5 manual syncs per hour.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } },
    );
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
  }
  try {
    const stats = await syncSiteSnapshots(userId, parsed.data.siteId, {
      windowDays: parsed.data.windowDays,
      force: parsed.data.force,
    });
    return NextResponse.json({ ok: true, data: stats });
  } catch (err) {
    if (err instanceof GscSyncError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.statusCode });
    }
    console.error('gsc sync error:', err);
    return NextResponse.json({ ok: false, error: 'Unable to refresh GSC data right now.' }, { status: 502 });
  }
}

export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const url = new URL(req.url);
  const parsed = getSchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid query' }, { status: 400 });
  }
  const sites = await prisma.connectedSite.findMany({
    where: { userId, ...(parsed.data.siteId ? { id: parsed.data.siteId } : {}) },
    select: {
      id: true,
      name: true,
      gscProperty: true,
      gscLastSyncAt: true,
      gscLastSyncStatus: true,
      gscLastError: true,
      gscSnapshotRows: true,
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  const now = Date.now();
  return NextResponse.json({
    ok: true,
    data: {
      sites: sites.map((s) => ({
        ...s,
        gscLastSyncAt: s.gscLastSyncAt ? s.gscLastSyncAt.toISOString() : null,
        freshnessDays: s.gscLastSyncAt ? Math.floor((now - s.gscLastSyncAt.getTime()) / 86_400_000) : null,
      })),
      windows: [...SYNC_WINDOWS],
    },
  });
}
