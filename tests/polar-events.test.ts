import { afterEach, describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { handlePolarEvent } from '@/lib/polar';

const cleanupIds: string[] = [];

async function createTestUser(tag: string) {
  const user = await prisma.user.create({
    data: {
      email: `polar-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@test.local`,
      passwordHash: 'test-only',
      credits: 10,
    },
  });
  return user;
}

afterEach(async () => {
  if (cleanupIds.length > 0) {
    await prisma.processedEvent.deleteMany({
      where: { eventId: { in: cleanupIds.splice(0, cleanupIds.length) } },
    });
  }
});

describe('Polar billing webhook events', () => {
  it('allocates plan credits once for the same paid order across different deliveries', async () => {
    const user = await createTestUser('order');
    const orderId = `order_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const firstDelivery = `delivery_first_${orderId}`;
    const secondDelivery = `delivery_second_${orderId}`;
    cleanupIds.push(`polar:event:${firstDelivery}`, `polar:event:${secondDelivery}`, `polar:order:${orderId}`);

    try {
      const event = {
        type: 'order.paid',
        timestamp: '2026-12-20T10:00:00.000Z',
        data: {
          id: orderId,
          billing_reason: 'subscription_create',
          customer: { external_id: user.id },
          metadata: { userId: user.id, planId: 'starter' },
        },
      };

      await handlePolarEvent(event, firstDelivery);
      await handlePolarEvent(event, secondDelivery);

      const fresh = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      expect(fresh.credits).toBe(60);

      const grants = await prisma.creditTransaction.count({
        where: { userId: user.id, reason: 'plan_purchase', amount: 50 },
      });
      expect(grants).toBe(1);
    } finally {
      await prisma.user.delete({ where: { id: user.id } }).catch(() => {});
    }
  }, 60_000);

  it('ignores an older subscription event after a newer revocation state was saved', async () => {
    const user = await createTestUser('ordering');
    const newerStateAt = new Date('2026-12-22T12:00:00.000Z');
    const staleDelivery = `delivery_stale_${user.id}`;
    const freshDelivery = `delivery_fresh_${user.id}`;
    cleanupIds.push(`polar:event:${staleDelivery}`, `polar:event:${freshDelivery}`);

    try {
      await prisma.subscription.create({
        data: {
          userId: user.id,
          plan: 'starter',
          status: 'cancelled',
          updatedAt: newerStateAt,
        },
      });

      const baseData = {
        customer: { external_id: user.id },
        metadata: { userId: user.id, planId: 'starter' },
        status: 'active',
      };

      await handlePolarEvent({
        type: 'subscription.active',
        timestamp: '2026-12-22T11:59:00.000Z',
        data: baseData,
      }, staleDelivery);

      const afterStale = await prisma.subscription.findUniqueOrThrow({ where: { userId: user.id } });
      expect(afterStale.status).toBe('cancelled');
      expect(afterStale.updatedAt.toISOString()).toBe(newerStateAt.toISOString());

      await handlePolarEvent({
        type: 'subscription.active',
        timestamp: '2026-12-22T12:01:00.000Z',
        data: baseData,
      }, freshDelivery);

      const afterFresh = await prisma.subscription.findUniqueOrThrow({ where: { userId: user.id } });
      expect(afterFresh.status).toBe('active');
      expect(afterFresh.updatedAt.toISOString()).toBe('2026-12-22T12:01:00.000Z');
    } finally {
      await prisma.user.delete({ where: { id: user.id } }).catch(() => {});
    }
  }, 60_000);
});
