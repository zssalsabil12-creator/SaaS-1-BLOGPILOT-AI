import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { getEntityPerformance } from '@/lib/revenue/analytics';

const querySchema = z.object({
  entity: z.enum(['article', 'campaign', 'link']),
  id: z.string().min(1).max(64),
  days: z.union([z.literal('7'), z.literal('28'), z.literal('90')]).optional().default('28'),
});

/** Entity drill-down: clicks, verified revenue per currency, EPC, quality, trend, related. */
export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`rev-perf:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const url = new URL(req.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid query' }, { status: 400 });
  }
  try {
    const data = await getEntityPerformance(userId, parsed.data.entity, parsed.data.id, Number(parsed.data.days) as 7 | 28 | 90);
    if (!data) {
      return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });
    }
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    console.error('revenue performance error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to load performance' }, { status: 500 });
  }
}
