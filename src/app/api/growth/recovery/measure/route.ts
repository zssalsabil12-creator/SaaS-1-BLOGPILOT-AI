import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { measureRecovery } from '@/lib/recovery/measure';

const querySchema = z.object({
  opportunityId: z.string().min(1).max(64),
});

/**
 * Before/after measurement around a recovery application date.
 * Reports "After recovery" deltas with window-matched metrics and
 * incomplete-data warnings — never causal claims.
 */
export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`recovery-measure:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const url = new URL(req.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid query' }, { status: 400 });
  }
  try {
    const data = await measureRecovery(userId, parsed.data.opportunityId);
    if (!data) {
      return NextResponse.json(
        { ok: false, error: 'No recovery record found — apply a recovery first, then measure.' },
        { status: 404 },
      );
    }
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    console.error('recovery measure error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to measure recovery' }, { status: 500 });
  }
}
