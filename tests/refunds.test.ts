import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { createSessionToken } from '@/lib/auth';
import { recordRefundReview, resolveRefundReview } from '@/lib/billing-refunds';
import { handlePayPalWebhook } from '@/lib/paypal';
import { GET as listRefunds } from '@/app/api/billing/refunds/route';
import { POST as resolveRoute } from '@/app/api/billing/refunds/[id]/resolve/route';

// Phase 13 §10–12: refund states are explicit, idempotent, and clamped.
// No double-apply, no negative balances, no cross-account visibility.

process.env['AUTH_SECRET'] ??= 'test-only-auth-secret-for-vitest-phase13';

async function setupUser(tag: string) {
  const u = await prisma.user.create({ data: { email: `p13r-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@t.dev`, passwordHash: 'x', credits: 50 } });
  return { u, token: createSessionToken({ userId: u.id }) };
}

const authed = (token: string, url: string, body?: unknown) =>
  new Request(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

describe('refund review idempotency', () => {
  it('duplicate events collapse onto one row with one clawback', async () => {
    const { u } = await setupUser('idem');
    try {
      const first = await recordRefundReview({
        provider: 'stripe', externalId: `stripe:test-${Date.now()}`, userId: u.id, status: 'applied', note: 't',
      });
      expect(first.duplicate).toBe(false);
      expect(first.deducted).toBe(10);
      const second = await recordRefundReview({
        provider: 'stripe', externalId: first.row.externalId, userId: u.id, status: 'applied', note: 't',
      });
      expect(second.duplicate).toBe(true);
      const balance = (await prisma.user.findUnique({ where: { id: u.id } }))?.credits;
      expect(balance).toBe(40); // exactly one 10-credit clawback, never two
      const rows = await prisma.refundReview.findMany({ where: { externalId: first.row.externalId } });
      expect(rows).toHaveLength(1);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);

  it('claws back at most the balance (never negative)', async () => {
    const { u } = await setupUser('broke');
    try {
      await prisma.user.update({ where: { id: u.id }, data: { credits: 3 } });
      const { deducted } = await recordRefundReview({
        provider: 'paddle', externalId: `paddle:test-${Date.now()}`, userId: u.id, status: 'applied',
      });
      expect(deducted).toBe(3);
      expect((await prisma.user.findUnique({ where: { id: u.id } }))?.credits).toBe(0);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});

describe('paypal refund webhooks', () => {
  it('records pending review + clawback for attributed refunds, pending-only when unknown', async () => {
    const { u } = await setupUser('pp');
    try {
      await handlePayPalWebhook({
        id: `pp-ref-${Date.now()}`, event_type: 'PAYMENT.CAPTURE.REFUNDED',
        resource: { id: 'refund-1', custom_id: `${u.id}:pro`, amount: { value: '79.00', currency_code: 'USD' } },
      });
      const row = await prisma.refundReview.findFirst({ where: { userId: u.id, provider: 'paypal' } });
      expect(row).not.toBeNull();
      expect(row?.status).toBe('applied');
      expect(row?.amountCents).toBe(7900);
      expect((await prisma.user.findUnique({ where: { id: u.id } }))?.credits).toBe(40);
      // Duplicate delivery: same external id, no second row, no second clawback.
      await handlePayPalWebhook({
        id: row!.externalId.replace('paypal:', ''), event_type: 'PAYMENT.CAPTURE.REFUNDED',
        resource: { id: 'refund-1', custom_id: `${u.id}:pro`, amount: { value: '79.00', currency_code: 'USD' } },
      });
      expect((await prisma.user.findUnique({ where: { id: u.id } }))?.credits).toBe(40);

      // Unknown transaction: pending row without a user, nothing moves.
      await handlePayPalWebhook({
        id: `pp-unknown-${Date.now()}`, event_type: 'PAYMENT.CAPTURE.REVERSED',
        resource: { id: 'refund-x', amount: { value: '10.00', currency_code: 'USD' } },
      });
      const orphan = await prisma.refundReview.findFirst({ where: { provider: 'paypal', status: 'pending' } });
      expect(orphan).not.toBeNull();
      expect(orphan?.userId).toBeNull();
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});

describe('refund review routes', () => {
  it('lists own rows, resolves once, hides foreign rows', async () => {
    const mine = await setupUser('mine');
    const theirs = await setupUser('theirs');
    try {
      const { row } = await recordRefundReview({
        provider: 'stripe', externalId: `stripe:own-${Date.now()}`, userId: mine.u.id, status: 'pending', note: 't',
      });
      const list = await listRefunds(authed(mine.token, 'http://localhost/api/billing/refunds'));
      expect(list.status).toBe(200);
      expect(JSON.stringify(await list.json())).toContain(row.id);
      const strangerList = await listRefunds(authed(theirs.token, 'http://localhost/api/billing/refunds'));
      expect(JSON.stringify(await strangerList.json())).not.toContain(row.id);

      const resolve = await resolveRoute(
        authed(mine.token, 'http://localhost/x', { decision: 'rejected' }),
        { params: Promise.resolve({ id: row.id }) },
      );
      expect(resolve.status).toBe(200);
      // Second resolution conflicts (already decided, never double-moves).
      const again = await resolveRoute(
        authed(mine.token, 'http://localhost/x', { decision: 'applied' }),
        { params: Promise.resolve({ id: row.id }) },
      );
      expect(again.status).toBe(409);
      // Foreign resolve is a 404 (never confirms existence).
      const foreign = await resolveRoute(
        authed(theirs.token, 'http://localhost/x', { decision: 'applied' }),
        { params: Promise.resolve({ id: row.id }) },
      );
      expect(foreign.status).toBe(404);
      // Direct helper honors ownership too.
      await expect(resolveRefundReview(theirs.u.id, row.id, 'applied')).rejects.toMatchObject({ statusCode: 404 });
    } finally {
      await prisma.user.delete({ where: { id: mine.u.id } }).catch(() => {});
      await prisma.user.delete({ where: { id: theirs.u.id } }).catch(() => {});
    }
  }, 60_000);
});
