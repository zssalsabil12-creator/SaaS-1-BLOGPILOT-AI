import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import prisma from '@/lib/prisma';
import { cancelPaddleSubscriptionForUser } from '@/lib/paddle';

const originalApiKey = process.env.PADDLE_API_KEY;
const originalPaddleEnv = process.env.PADDLE_ENV;

async function createUserAndSubscription(tag: string, status: string) {
  const user = await prisma.user.create({
    data: {
      email: `paddle-cancel-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@t.dev`,
      passwordHash: 'test-only',
      credits: 0,
    },
  });

  const subscriptionId = `sub_test_${tag}_${Date.now()}`;
  await prisma.subscription.create({
    data: {
      userId: user.id,
      plan: 'pro',
      status,
      paddleSubscriptionId: subscriptionId,
    },
  });

  return { user, subscriptionId };
}

describe('Paddle subscription cancellation', () => {
  beforeEach(() => {
    process.env.PADDLE_API_KEY = 'pdl_sdbx_test_only';
    process.env.PADDLE_ENV = 'sandbox';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalApiKey === undefined) delete process.env.PADDLE_API_KEY;
    else process.env.PADDLE_API_KEY = originalApiKey;
    if (originalPaddleEnv === undefined) delete process.env.PADDLE_ENV;
    else process.env.PADDLE_ENV = originalPaddleEnv;
  });

  it('schedules cancellation for the end of the billing period and is idempotent', async () => {
    const { user, subscriptionId } = await createUserAndSubscription('active', 'active');
    const effectiveAt = '2027-01-20T00:00:00.000Z';
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        data: {
          id: subscriptionId,
          status: 'active',
          scheduled_change: { action: 'cancel', effective_at: effectiveAt },
        },
      }), { status: 200, headers: { 'content-type': 'application/json' } }),
    );
    vi.stubGlobal('fetch', fetchMock);

    try {
      const result = await cancelPaddleSubscriptionForUser(user.id);
      expect(result).toEqual({
        paddleSubscription: true,
        cancelled: true,
        atPeriodEnd: true,
        effectiveAt,
      });

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toContain(`/subscriptions/${subscriptionId}/cancel`);
      expect(init.method).toBe('POST');
      expect(JSON.parse(String(init.body))).toEqual({ effective_from: 'next_billing_period' });

      const saved = await prisma.subscription.findUnique({ where: { userId: user.id } });
      expect(saved?.cancelAtPeriodEnd).toBe(true);
      expect(saved?.currentPeriodEnd?.toISOString()).toBe(effectiveAt);

      const repeated = await cancelPaddleSubscriptionForUser(user.id);
      expect(repeated.atPeriodEnd).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      await prisma.user.delete({ where: { id: user.id } }).catch(() => {});
    }
  }, 60_000);

  it('cancels a paused subscription immediately', async () => {
    const { user, subscriptionId } = await createUserAndSubscription('paused', 'paused');
    const canceledAt = '2026-12-20T18:00:00.000Z';
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        data: {
          id: subscriptionId,
          status: 'canceled',
          canceled_at: canceledAt,
        },
      }), { status: 200, headers: { 'content-type': 'application/json' } }),
    );
    vi.stubGlobal('fetch', fetchMock);

    try {
      const result = await cancelPaddleSubscriptionForUser(user.id);
      expect(result.atPeriodEnd).toBe(false);
      expect(result.effectiveAt).toBe(canceledAt);

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(JSON.parse(String(init.body))).toEqual({ effective_from: 'immediately' });

      const saved = await prisma.subscription.findUnique({ where: { userId: user.id } });
      expect(saved?.status).toBe('cancelled');
      expect(saved?.cancelAtPeriodEnd).toBe(true);
    } finally {
      await prisma.user.delete({ where: { id: user.id } }).catch(() => {});
    }
  }, 60_000);
});
