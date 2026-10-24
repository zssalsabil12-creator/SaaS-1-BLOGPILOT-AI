import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { getReconcile } from '@/lib/revenue/analytics';

const querySchema = z.object({
  days: z.union([z.literal('7'), z.literal('28'), z.literal('90')]).optional().default('28'),
});

/**
 * Import reconciliation: clicks with no matching revenue, revenue with no
 * matching clicks, and the attribution-quality breakdown. Diagnostic only —
 * a click without revenue is NOT proof of no conversion.
 */
export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`rev-reconcile:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const url = new URL(req.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid query' }, { status: 400 });
  }
  try {
    const data = await getReconcile(userId, Number(parsed.data.days) as 7 | 28 | 90);
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    console.error('revenue reconcile error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to reconcile revenue' }, { status: 500 });
  }
}
