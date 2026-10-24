import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { resolveSitePolicy } from '@/lib/autopilot/policy';
import { runAutopilot } from '@/lib/autopilot/run';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';

const bodySchema = z.object({ siteId: z.string().min(1).max(64) });

/**
 * Execute one autopilot run for a site: lock → decide → execute approved
 * automatics → queue approvals → verify → report. L0 evaluates and reports
 * only. One run per site at a time; a held lock returns `locked: true`
 * instead of stacking runs.
 */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
  }
  // Workspace-aware runs (manager+); tenancy resolves via the site.
  // Unknown/foreign sites map to 404 (never confirm existence).
  let userId: string;
  try {
    const { authorizeSite } = await import('@/lib/agency/route-scope');
    ({ ownerId: userId } = await authorizeSite(req, parsed.data.siteId, 'manager'));
  } catch (e) {
    if (getErrorStatus(e) === 401) {
      return NextResponse.json({ ok: false, error: getErrorMessage(e, 'Access denied') }, { status: 401 });
    }
    return NextResponse.json({ ok: false, error: 'Site not found' }, { status: 404 });
  }
  const rl = await checkRateLimit(`autopilot-run:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const policy = await resolveSitePolicy(userId, parsed.data.siteId);
  if (!policy) {
    return NextResponse.json({ ok: false, error: 'Site not found' }, { status: 404 });
  }
  try {
    const report = await runAutopilot(userId, parsed.data.siteId, { trigger: 'manual' });
    return NextResponse.json({ ok: true, data: report });
  } catch (error) {
    console.error('autopilot run error:', error);
    return NextResponse.json({ ok: false, error: 'Autopilot run failed' }, { status: 500 });
  }
}
