import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { resolveSitePolicy } from '@/lib/autopilot/policy';
import { runAutopilot } from '@/lib/autopilot/run';

const bodySchema = z.object({ siteId: z.string().min(1).max(64) });

/**
 * Dry run: the full decide pipeline with ZERO mutations — no locks, no
 * audit rows, no claims, no AI calls. Shows what would happen if the
 * policy were active: counts + per-opportunity proposed actions with risk,
 * evidence, objectives, and approval requirements.
 */
export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`autopilot-dryrun:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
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
  const policy = await resolveSitePolicy(userId, parsed.data.siteId);
  if (!policy) {
    return NextResponse.json({ ok: false, error: 'Site not found' }, { status: 404 });
  }
  try {
    const report = await runAutopilot(userId, parsed.data.siteId, { dryRun: true, trigger: 'manual' });
    return NextResponse.json({ ok: true, data: report });
  } catch (error) {
    console.error('autopilot dry-run error:', error);
    return NextResponse.json({ ok: false, error: 'Dry run failed' }, { status: 500 });
  }
}
