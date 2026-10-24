import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { setPaused } from '@/lib/autopilot/policy';
import { logActivity } from '@/lib/agent-governance';

const bodySchema = z.object({ siteId: z.string().min(1).max(64) });

/** Resume automatic execution. The failure counter is history-derived, so it resets on the next success. */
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
    await setPaused(userId, parsed.data.siteId, false, null);
    await logActivity({
      userId, siteId: parsed.data.siteId, agent: 'system', action: 'autopilot-resumed',
      reason: 'resumed by user',
    });
    return NextResponse.json({ ok: true, data: { paused: false } });
  } catch {
    return NextResponse.json({ ok: false, error: 'Site not found' }, { status: 404 });
  }
}
