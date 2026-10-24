import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { checkRateLimit } from '@/lib/rate-limit';
import { detectGrowthOpportunities } from '@/lib/growth/detector';
import { persistDetectionResults } from '@/lib/growth/opportunity-store';

/**
 * Scheduled growth-opportunity detection (server-to-server) — Blocker 2 closure.
 *
 * Trigger: Vercel Cron `30 3 * * *` (see vercel.json, right after the 03:00
 * GSC sync so detection consumes fresh snapshots, before the 04:00 autopilot
 * tick which reads the GrowthOpportunity rows this job maintains), or a
 * self-hosted cron hitting this URL.
 *
 * Auth: `Authorization: Bearer <CRON_SECRET>` (same pattern as the GSC,
 * autopilot, and prune crons). The path is whitelisted in src/proxy.ts so the
 * edge gate lets the scheduler's bearer token through.
 *
 * Safety spine (mirrors /api/gsc/sync/cron):
 * - Tenant-safe: every site is processed under its own userId; the detector
 *   and store scope every query by userId. No cross-tenant reads or writes.
 * - Idempotent: persistDetectionResults upserts by the unique [userId, key]
 *   constraint; re-running changes nothing except lastSeenAt, and concurrent
 *   runs arbitrate through P2002 fallback (no duplicates, no 500s).
 * - Retry-safe: failed sites are reported per-site and never abort the run;
 *   the next tick re-attempts them via oldest-first rotation.
 * - Bounded: MAX_SITES_PER_RUN keeps the run inside the 60s serverless
 *   window; eligible/considered/skipped counts make partial runs explicit.
 *
 * Optional `?siteId=` scopes the tick to one site (targeted runs, debugging,
 * deterministic tests); without it the scheduler rotates all active sites.
 */

const CRON_WINDOW = { windowMs: 3_600_000, maxRequests: 10 };
const MAX_SITES_PER_RUN = 5;

const querySchema = z.object({ siteId: z.string().min(1).max(64).optional() });

function cronSecret(): string | null {
  const s = process.env['CRON_SECRET']?.trim();
  return s && s.length >= 16 ? s : null;
}

interface SiteResult {
  siteId: string;
  ok: boolean;
  created?: number;
  updated?: number;
  reactivated?: number;
  expired?: number;
  active?: number;
  sources?: Record<string, string>;
  error?: string;
}

export async function GET(req: Request) {
  const secret = cronSecret();
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: 'Scheduled detection is not configured (CRON_SECRET missing). Use manual refresh.' },
      { status: 503 },
    );
  }
  const auth = req.headers.get('authorization');
  if (auth !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
  }
  const rl = await checkRateLimit('growth-opportunities-cron', CRON_WINDOW);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Cron invocations are rate limited.' }, { status: 429 });
  }
  const url = new URL(req.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid query' }, { status: 400 });
  }

  const scopedSiteId = parsed.data.siteId ?? null;
  let sites: Array<{ id: string; userId: string }>;
  let eligibleCount: number;
  if (scopedSiteId) {
    const site = await prisma.connectedSite.findUnique({
      where: { id: scopedSiteId },
      select: { id: true, userId: true },
    });
    if (!site) {
      return NextResponse.json({ ok: false, error: 'Site not found' }, { status: 404 });
    }
    sites = [site];
    eligibleCount = 1;
  } else {
    // Oldest-touched-first rotation: updatedAt moves on every site mutation
    // (sync markers, settings), so the fleet rotates naturally across ticks.
    eligibleCount = await prisma.connectedSite.count({ where: { isActive: true } });
    sites = await prisma.connectedSite.findMany({
      where: { isActive: true },
      select: { id: true, userId: true },
      orderBy: { updatedAt: 'asc' },
      take: MAX_SITES_PER_RUN,
    });
  }

  const results: SiteResult[] = [];
  const totals = { created: 0, updated: 0, reactivated: 0, expired: 0, active: 0 };
  for (const site of sites) {
    try {
      const detected = await detectGrowthOpportunities(site.userId, site.id);
      const summary = await persistDetectionResults(site.userId, site.id, detected.items);
      totals.created += summary.created;
      totals.updated += summary.updated;
      totals.reactivated += summary.reactivated;
      totals.expired += summary.expired;
      totals.active += summary.active;
      results.push({ siteId: site.id, ok: true, ...summary, sources: detected.sources });
    } catch (err) {
      results.push({
        siteId: site.id,
        ok: false,
        error: err instanceof Error ? err.message.slice(0, 200) : 'Detection failed',
      });
    }
  }

  const succeeded = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok).length;
  const skipped = Math.max(0, eligibleCount - sites.length);
  return NextResponse.json({
    ok: true,
    data: {
      status: skipped === 0 ? 'complete' : 'partial',
      reason:
        skipped === 0
          ? null
          : `Per-run cap (${MAX_SITES_PER_RUN}); ${skipped} site(s) rotate into the next run`,
      sitesEligible: eligibleCount,
      sitesConsidered: sites.length,
      sitesSkipped: skipped,
      succeeded,
      failed,
      totals,
      results,
    },
  });
}
