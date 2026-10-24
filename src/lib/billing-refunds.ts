/**
 * Refund review states (Phase 13 §10–11). One row per provider refund event,
 * keyed by external id — duplicates collapse onto the same row and can never
 * double-apply. Money movement (fixed-10 clamped clawback, consistent with
 * Stripe/Paddle) happens once, at record time, only when the user resolves.
 */

import prisma from '@/lib/prisma';
import { deductCreditsCapped } from '@/lib/credits';

export type RefundStatus = 'pending' | 'applied' | 'rejected';

export interface RefundInput {
  provider: string;
  externalId: string;
  userId?: string | null;
  amountCents?: number | null;
  currency?: string | null;
  /** 'applied' when effects already happened (Stripe/Paddle auto paths). */
  status?: RefundStatus;
  note?: string | null;
}

/**
 * Idempotent record: first call creates (and claws back when applied with a
 * known user); repeats return the existing row untouched.
 */
export async function recordRefundReview(input: RefundInput) {
  const existing = await prisma.refundReview.findUnique({
    where: { externalId: input.externalId },
  });
  if (existing) return { row: existing, duplicate: true as const };

  let deducted = 0;
  if (input.status === 'applied' && input.userId) {
    deducted = await deductCreditsCapped(input.userId, 10, 'refund', `Refund ${input.provider}:${input.externalId}`).catch(() => 0);
  }
  const row = await prisma.refundReview.create({
    data: {
      provider: input.provider.slice(0, 40),
      externalId: input.externalId.slice(0, 200),
      userId: input.userId ?? null,
      amountCents: input.amountCents ?? null,
      currency: input.currency ?? null,
      status: input.status ?? 'pending',
      note: input.note?.slice(0, 500) ?? null,
      decidedAt: input.status === 'pending' ? null : new Date(),
    },
  });
  return { row, duplicate: false as const, deducted };
}

/** Owner-scoped resolution: pending → applied|rejected. No money moves here. */
export async function resolveRefundReview(userId: string, id: string, decision: 'applied' | 'rejected') {
  const row = await prisma.refundReview.findFirst({ where: { id, userId } });
  if (!row) {
    throw Object.assign(new Error('Refund review not found'), { statusCode: 404 });
  }
  if (row.status !== 'pending') {
    throw Object.assign(new Error(`Already ${row.status}`), { statusCode: 409 });
  }
  return prisma.refundReview.update({
    where: { id },
    data: { status: decision, decidedAt: new Date() },
  });
}
