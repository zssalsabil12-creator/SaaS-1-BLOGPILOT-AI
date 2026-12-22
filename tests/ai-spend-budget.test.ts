import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  budgets: new Map<string, {
    id: string;
    budgetMicros: number;
    reservedMicros: number;
    spentMicros: number;
  }>(),
  reservations: new Map<string, {
    id: string;
    budgetId: string;
    reservedMicros: number;
    actualMicros: number | null;
    status: string;
    createdAt: Date;
  }>(),
  subscriptions: new Map<string, {
    plan: string;
    status: string;
    currentPeriodEnd: Date | null;
    cancelAtPeriodEnd?: boolean;
  }>(),
  sequence: 0,
}));

vi.mock('@/lib/prisma', () => {
  const tx = {
    aiSpendBudget: {
      upsert: async ({ where, create, update }: any) => {
        const current = db.budgets.get(where.id);
        if (current) {
          current.budgetMicros = update.budgetMicros;
          return { ...current };
        }
        const fresh = { ...create };
        db.budgets.set(where.id, fresh);
        return { ...fresh };
      },
      update: async ({ where, data }: any) => {
        const current = db.budgets.get(where.id);
        if (!current) throw new Error('budget row missing');
        if (data.reservedMicros?.increment != null) current.reservedMicros += data.reservedMicros.increment;
        if (data.reservedMicros?.decrement != null) current.reservedMicros -= data.reservedMicros.decrement;
        if (data.spentMicros?.increment != null) current.spentMicros += data.spentMicros.increment;
        return { ...current };
      },
    },
    aiSpendReservation: {
      create: async ({ data }: any) => {
        db.sequence += 1;
        const id = 'reservation-' + db.sequence;
        const row = { id, ...data, actualMicros: null, createdAt: new Date() };
        db.reservations.set(id, row);
        return { id };
      },
      findMany: async ({ where }: any) => {
        const rows = Array.from(db.reservations.values()).filter((row) =>
          row.budgetId === where.budgetId &&
          row.status === where.status &&
          row.createdAt < where.createdAt.lt,
        );
        return rows.map((row) => ({ id: row.id, reservedMicros: row.reservedMicros }));
      },
      findUnique: async ({ where }: any) => {
        const row = db.reservations.get(where.id);
        return row ? { ...row } : null;
      },
      updateMany: async ({ where, data }: any) => {
        const row = db.reservations.get(where.id);
        if (!row || row.status !== where.status) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      },
    },
  };

  return {
    default: {
      subscription: {
        findUnique: async ({ where }: any) => db.subscriptions.get(where.userId) ?? null,
      },
      $transaction: async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
    },
  };
});

import { AIBudgetExceededError } from '@/lib/ai/errors';
import { getAiBudgetPeriodKey, reserveAiSpend, settleAiSpend } from '@/lib/ai/spend-budget';
import { getPlanConfig } from '@/lib/billing';

beforeEach(() => {
  db.budgets.clear();
  db.reservations.clear();
  db.subscriptions.clear();
  db.sequence = 0;
  vi.unstubAllEnvs();
});

describe('monthly AI spend budget', () => {
  it('uses UTC calendar months for predictable shared budget resets', () => {
    expect(getAiBudgetPeriodKey(new Date('2026-12-31T23:59:59.000Z'))).toBe('2026-12');
    expect(getAiBudgetPeriodKey(new Date('2027-01-01T00:00:00.000Z'))).toBe('2027-01');
  });

  it('blocks public free-tool AI before the provider call when the shared cap is zero', async () => {
    vi.stubEnv('AI_PUBLIC_FREE_MONTHLY_BUDGET_USD', '0');

    await expect(reserveAiSpend({
      context: { operation: 'free_tool_test', source: 'free-tool' },
      provider: 'cloudflare',
      model: '@cf/zai-org/glm-4.7-flash',
      promptChars: 500,
      maxOutputTokens: 500,
    })).rejects.toBeInstanceOf(AIBudgetExceededError);

    const budget = db.budgets.get('public-free:' + getAiBudgetPeriodKey());
    expect(budget?.reservedMicros).toBe(0);
    expect(db.reservations.size).toBe(0);
  });

  it('never allows an environment override to raise a shared service budget to ten dollars', async () => {
    vi.stubEnv('AI_PUBLIC_FREE_MONTHLY_BUDGET_USD', '25');
    await reserveAiSpend({
      context: { operation: 'public_budget_clamp', source: 'free-tool' },
      provider: 'cloudflare',
      model: '@cf/zai-org/glm-4.7-flash',
      promptChars: 100,
      maxOutputTokens: 100,
    });
    expect(db.budgets.get('public-free:' + getAiBudgetPeriodKey())?.budgetMicros).toBe(9_990_000);
  });
  it('uses plan-specific account ceilings and settles reservations exactly once', async () => {
    db.subscriptions.set('starter-user', {
      plan: 'starter',
      status: 'active',
      currentPeriodEnd: new Date(Date.now() + 86_400_000),
    });

    const reservation = await reserveAiSpend({
      context: { operation: 'article_generation_section', userId: 'starter-user', source: 'background' },
      provider: 'cloudflare',
      model: '@cf/zai-org/glm-4.7-flash',
      promptChars: 2_000,
      maxOutputTokens: 500,
    });

    const key = 'account:starter-user:' + getAiBudgetPeriodKey();
    const before = db.budgets.get(key)!;
    expect(before.budgetMicros).toBe(4_000_000);
    expect(before.reservedMicros).toBeGreaterThan(0);
    expect(before.spentMicros).toBe(0);

    const result = {
      text: 'A short generated section.',
      truncated: false,
      provider: 'cloudflare' as const,
      model: '@cf/zai-org/glm-4.7-flash',
      usage: { inputTokens: 100, outputTokens: 25, totalTokens: 125 },
    };
    await settleAiSpend(reservation, { result });
    const settled = db.budgets.get(key)!;
    expect(settled.reservedMicros).toBe(0);
    expect(settled.spentMicros).toBeGreaterThan(0);

    const spentAfterFirstSettlement = settled.spentMicros;
    await settleAiSpend(reservation, { result });
    expect(db.budgets.get(key)!.spentMicros).toBe(spentAfterFirstSettlement);
  });

  it('blocks an account before its plan ceiling can be exceeded', async () => {
    db.subscriptions.set('starter-user', {
      plan: 'starter',
      status: 'active',
      currentPeriodEnd: new Date(Date.now() + 86_400_000),
    });

    const params = {
      context: { operation: 'stress_test', userId: 'starter-user', source: 'app' as const },
      provider: 'cloudflare' as const,
      model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      promptChars: 0,
      maxOutputTokens: 16_384,
    };

    let successfulReservations = 0;
    for (let i = 0; i < 100; i++) {
      try {
        await reserveAiSpend(params);
        successfulReservations += 1;
      } catch (error) {
        expect(error).toBeInstanceOf(AIBudgetExceededError);
        break;
      }
    }

    expect(successfulReservations).toBeGreaterThan(1);
    expect(successfulReservations).toBeLessThan(100);
    const budget = db.budgets.get('account:starter-user:' + getAiBudgetPeriodKey())!;
    expect(budget.spentMicros + budget.reservedMicros).toBeLessThanOrEqual(budget.budgetMicros);
  });

  it('keeps a cancelled-but-paid-through subscription on its paid AI allowance', async () => {
    db.subscriptions.set('cancelled-starter', {
      plan: 'starter',
      status: 'cancelled',
      cancelAtPeriodEnd: true,
      currentPeriodEnd: new Date(Date.now() + 86_400_000),
    });
    await reserveAiSpend({
      context: { operation: 'paid_period_test', userId: 'cancelled-starter', source: 'app' },
      provider: 'cloudflare',
      model: '@cf/zai-org/glm-4.7-flash',
      promptChars: 100,
      maxOutputTokens: 100,
    });
    expect(db.budgets.get('account:cancelled-starter:' + getAiBudgetPeriodKey())?.budgetMicros).toBe(4_000_000);
  });

  it('returns a fully expired cancelled subscription to the free AI allowance', async () => {
    db.subscriptions.set('expired-starter', {
      plan: 'starter',
      status: 'cancelled',
      cancelAtPeriodEnd: true,
      currentPeriodEnd: new Date(Date.now() - 86_400_000),
    });
    await reserveAiSpend({
      context: { operation: 'expired_period_test', userId: 'expired-starter', source: 'app' },
      provider: 'cloudflare',
      model: '@cf/zai-org/glm-4.7-flash',
      promptChars: 100,
      maxOutputTokens: 100,
    });
    expect(db.budgets.get('account:expired-starter:' + getAiBudgetPeriodKey())?.budgetMicros).toBe(250_000);
  });
  it('reconciles stale in-flight reservations conservatively after the provider deadline', async () => {
    db.subscriptions.set('stale-user', {
      plan: 'starter',
      status: 'active',
      currentPeriodEnd: new Date(Date.now() + 86_400_000),
    });
    const budgetId = 'account:stale-user:' + getAiBudgetPeriodKey();
    db.budgets.set(budgetId, {
      id: budgetId,
      budgetMicros: 4_000_000,
      reservedMicros: 600_000,
      spentMicros: 0,
    });
    db.reservations.set('orphaned-reservation', {
      id: 'orphaned-reservation',
      budgetId,
      reservedMicros: 600_000,
      actualMicros: null,
      status: 'reserved',
      createdAt: new Date(Date.now() - 20 * 60 * 1000),
    });

    const current = await reserveAiSpend({
      context: { operation: 'after_crash_test', userId: 'stale-user', source: 'app' },
      provider: 'cloudflare',
      model: '@cf/zai-org/glm-4.7-flash',
      promptChars: 100,
      maxOutputTokens: 100,
    });

    const orphan = db.reservations.get('orphaned-reservation')!;
    expect(orphan.status).toBe('expired');
    expect(orphan.actualMicros).toBe(600_000);
    expect(db.budgets.get(budgetId)?.spentMicros).toBe(600_000);
    expect(db.budgets.get(budgetId)?.reservedMicros).toBe(current.reservedMicros);
  });
  it('keeps all subscription account ceilings below ten dollars', () => {
    expect(getPlanConfig('free').aiMonthlyBudgetUsd).toBeLessThan(10);
    expect(getPlanConfig('starter').aiMonthlyBudgetUsd).toBe(4);
    expect(getPlanConfig('pro').aiMonthlyBudgetUsd).toBe(8);
    expect(getPlanConfig('agency').aiMonthlyBudgetUsd).toBe(9.5);
  });
});
