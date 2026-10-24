import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { checkRateLimit } from '@/lib/rate-limit';
import { runAutopilot } from '@/lib/autopilot/run';
import { getPlanConfig } from '@/lib/billing';

const MAX_SITES_PER_RUN = 5;

const querySchema = z.object({ siteId: z.string().min(1).max(64).optional() });

/**
 * Scheduled autopilot trigger (existing Vercel Cron infrastructure — same
 * CRON_SECRET pattern as /api/gsc/sync/cron). Runs only for sites where:
 *  - automationLevel is 'autopilot' with the explicit growth opt-in (L3)
 *  - autopilot is not paused
 *  - the site is active and within the user's plan site limit
 *
 * Per-site failures never abort the run. Manual levels (0–2) are never
 * touched by the scheduler — continuous execution is an explicit L3 choice.
 *
 * Optional `?siteId=` scopes the tick to one site (targeted/debugging runs
 * and deterministic tests); without it the scheduler scans all candidates.
 */
export async function GET(req: Request) {
  const secret = process.env['CRON_SECRET'];
  if (!secret || secret.length < 16) {
    return NextResponse.json({ ok: false, error: 'Cron not configured' }, { status: 500 });
  }
  const auth = req.headers.get('authorization');
  if (auth !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  const rl = await checkRateLimit('autopilot-cron', { windowMs: 3_600_000, maxRequests: 10 });
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const url = new URL(req.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid query' }, { status: 400 });
  }

  const sites = await prisma.connectedSite.findMany({
    where: {
      isActive: true,
      automationLevel: 'autopilot',
      ...(parsed.data.siteId ? { id: parsed.data.siteId } : {}),
    },
    select: { id: true, userId: true, agentPermissions: true, user: { select: { subscription: true } } },
    orderBy: { updatedAt: 'asc' },
    take: 50,
  });

  const results: Array<{ siteId: string; ran: boolean; reason: string }> = [];
  let ran = 0;
  for (const site of sites) {
    if (ran >= MAX_SITES_PER_RUN) break;
    const perms = (site.agentPermissions ?? {}) as Record<string, unknown>;
    if (perms['growth'] !== true) {
      results.push({ siteId: site.id, ran: false, reason: 'not-opted-in (growth flag off)' });
      continue;
    }
    if (perms['paused'] === true) {
      results.push({ siteId: site.id, ran: false, reason: 'paused' });
      continue;
    }
    // Plan gate: the site must be within the user's plan site limit.
    try {
      const plan = getPlanConfig(site.user.subscription?.plan ?? null);
      const siteCount = await prisma.connectedSite.count({ where: { userId: site.userId } });
      if (siteCount > plan.maxSites) {
        results.push({ siteId: site.id, ran: false, reason: 'over plan site limit' });
        continue;
      }
    } catch {
      results.push({ siteId: site.id, ran: false, reason: 'plan check failed' });
      continue;
    }
    try {
      const report = await runAutopilot(site.userId, site.id, { trigger: 'cron' });
      ran++;
      results.push({
        siteId: site.id,
        ran: !report.locked,
        reason: report.locked ? 'another run holds the lock' : report.headline,
      });
    } catch (err) {
      results.push({ siteId: site.id, ran: false, reason: err instanceof Error ? err.message.slice(0, 120) : 'run crashed' });
    }
  }

  return NextResponse.json({ ok: true, data: { sitesConsidered: sites.length, runsStarted: ran, results } });
}
