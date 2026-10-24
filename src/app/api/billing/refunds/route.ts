import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';

/**
 * Own refund reviews (Phase 13 §10). Transparency for the account owner:
 * every recorded refund event with its state. No money moves here.
 */
export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`billing:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const rows = await prisma.refundReview.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: {
      id: true, provider: true, amountCents: true, currency: true,
      status: true, note: true, createdAt: true, decidedAt: true,
    },
  });
  return NextResponse.json({ ok: true, data: { reviews: rows } });
}
