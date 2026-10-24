import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { setPaused } from '@/lib/autopilot/policy';
import { logActivity } from '@/lib/agent-governance';

const bodySchema = z.object({
  siteId: z.string().min(1).max(64),
  reason: z.string().max(200).optional(),
});

/** Pause automatic execution for a site. Detection/reporting still work. */
export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`autopilot:${userId}`, RATE_LIMITS.auth);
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
  try {
    await setPaused(userId, parsed.data.siteId, true, parsed.data.reason ?? 'paused by user');
    await logActivity({
      userId, siteId: parsed.data.siteId, agent: 'system', action: 'autopilot-paused',
      reason: parsed.data.reason ?? 'paused by user',
    });
    return NextResponse.json({ ok: true, data: { paused: true } });
  } catch (error) {
    const code = typeof error === 'object' && error !== null && 'statusCode' in error ? 404 : 500;
    return NextResponse.json(
      { ok: false, error: code === 404 ? 'Site not found' : 'Pause failed' },
      { status: code },
    );
  }
}
