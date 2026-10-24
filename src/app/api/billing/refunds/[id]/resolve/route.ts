import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { resolveRefundReview } from '@/lib/billing-refunds';

const bodySchema = z.object({ decision: z.enum(['applied', 'rejected']) });

/**
 * Resolve one of your own pending refund reviews (Phase 13 §10).
 * Bookkeeping only — clawbacks happen once at record time and are never
 * re-applied here, so resolving twice (or concurrently) cannot double-move.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`billing:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const { id } = await params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid input' }, { status: 400 });
  }
  try {
    const row = await resolveRefundReview(userId, id, parsed.data.decision);
    return NextResponse.json({ ok: true, data: { review: { id: row.id, status: row.status } } });
  } catch (err) {
    const statusCode =
      typeof err === 'object' && err !== null && 'statusCode' in err && typeof (err as { statusCode: unknown }).statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : 400;
    const message = err instanceof Error ? err.message : 'Resolve failed';
    // Foreign ids resolve to 404 (never confirm another account's rows).
    return NextResponse.json({ ok: false, error: message }, { status: statusCode });
  }
}
