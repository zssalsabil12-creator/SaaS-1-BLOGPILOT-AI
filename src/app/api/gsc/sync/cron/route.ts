import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { checkRateLimit } from '@/lib/rate-limit';
import { syncSiteSnapshots, GscSyncError } from '@/lib/gsc-sync';

/**
 * Scheduled GSC snapshot sync (server-to-server).
 *
 * Trigger: Vercel Cron (see vercel.json) or self-hosted cron hitting this URL.
 * Auth: `Authorization: Bearer <CRON_SECRET>` — Vercel sends CRON_SECRET
 * automatically for cron invocations. Without a configured secret this route
 * returns 503 and only manual per-user sync works (honest, never open).
 *
 * Behavior: syncs bound sites (gscProperty set) whose last sync is older
 * than 20h (or never), capped at 25 sites per run. Per-site failures are
 * recorded on the site row and never abort the run.
 */

const CRON_WINDOW = { windowMs: 3_600_000, maxRequests: 10 };
const STALE_AFTER_MS = 20 * 3_600_000;
// A site sync makes ~33 bounded GSC calls (~10–25s). The cap keeps a run
// inside the 60s serverless window; oldest-first ordering rotates the fleet.
const MAX_SITES_PER_RUN = 5;

function cronSecret(): string | null {
  const s = process.env['CRON_SECRET']?.trim();
  return s && s.length >= 16 ? s : null;
}

export async function GET(req: Request) {
  const secret = cronSecret();
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: 'Scheduled sync is not configured (CRON_SECRET missing). Use manual sync.' },
      { status: 503 },
    );
  }
  const auth = req.headers.get('authorization');
  if (auth !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
  }
  const rl = await checkRateLimit('gsc-sync-cron', CRON_WINDOW);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Cron invocations are rate limited.' }, { status: 429 });
  }

  const cutoff = new Date(Date.now() - STALE_AFTER_MS);
  // Total eligible (for honest partial-run reporting — never claim a full
  // sync when the per-run cap leaves sites for the next rotation).
  const eligibleCount = await prisma.connectedSite.count({
    where: {
      gscProperty: { not: null },
      OR: [{ gscLastSyncAt: null }, { gscLastSyncAt: { lt: cutoff } }],
    },
  });
  const sites = await prisma.connectedSite.findMany({
    where: {
      gscProperty: { not: null },
      OR: [{ gscLastSyncAt: null }, { gscLastSyncAt: { lt: cutoff } }],
    },
    select: { id: true, userId: true },
    // Explicit NULLS FIRST: SQLite sorts nulls first in ASC by accident, but
    // PostgreSQL sorts them last — without this, never-synced sites would
    // starve behind the per-run cap on production Postgres.
    orderBy: { gscLastSyncAt: { sort: 'asc', nulls: 'first' } },
    take: MAX_SITES_PER_RUN,
  });

  const results: Array<{ siteId: string; ok: boolean; error?: string; rowsInserted?: number }> = [];
  for (const site of sites) {
    try {
      const stats = await syncSiteSnapshots(site.userId, site.id, { windowDays: 28 });
      results.push({ siteId: site.id, ok: true, rowsInserted: stats.rowsInserted });
    } catch (err) {
      results.push({
        siteId: site.id,
        ok: false,
        error: err instanceof GscSyncError ? err.message : 'Sync failed',
      });
    }
  }

  const succeeded = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok).length;
  const skipped = Math.max(0, eligibleCount - sites.length);
  return NextResponse.json({
    ok: true,
    data: {
      // Explicit run status (§20): complete only when every eligible site
      // was attempted in this run.
      status: skipped === 0 ? 'complete' : 'partial',
      reason: skipped === 0 ? null : `Per-run cap (${MAX_SITES_PER_RUN}); ${skipped} site(s) rotate into the next run`,
      sitesEligible: eligibleCount,
      sitesConsidered: sites.length,
      sitesSkipped: skipped,
      succeeded,
      failed,
      results,
    },
  });
}
