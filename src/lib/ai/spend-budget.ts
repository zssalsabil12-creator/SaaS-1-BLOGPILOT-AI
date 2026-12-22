import { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { getPlanConfig } from '@/lib/billing';
import { AIBudgetExceededError, AIUnavailableError, type AIErrorKind } from '@/lib/ai/errors';
import { estimateAiCost } from '@/lib/ai/pricing';
import type { AiUsageContext, GenerateResult, ProviderId } from '@/lib/ai/types';

const RESERVATION_SAFETY_FACTOR = 1.5;
const PUBLIC_FREE_FALLBACK_USD = 5;
const SYSTEM_FALLBACK_USD = 1;
const STALE_RESERVATION_TTL_MS = 15 * 60 * 1000;

export interface AiSpendReservation {
  ids: string[];
  provider: ProviderId;
  requestedModel: string;
  reservedMicros: number;
  promptChars: number;
  maxOutputTokens: number;
}

interface BudgetDefinition {
  id: string;
  limitMicros: number;
  scope: 'public-free' | 'account' | 'system';
}

function usdToMicros(value: number): number {
  return Math.max(0, Math.round(value * 1_000_000));
}

function envBudget(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw || !raw.trim()) return usdToMicros(fallback);
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? usdToMicros(Math.min(9.99, parsed)) : usdToMicros(fallback);
}

function periodKey(now = new Date()): string {
  return now.getUTCFullYear() + '-' + String(now.getUTCMonth() + 1).padStart(2, '0');
}

async function accountBudget(userId: string, period: string): Promise<BudgetDefinition> {
  const subscription = await prisma.subscription.findUnique({
    where: { userId },
    select: { plan: true, status: true, currentPeriodEnd: true, cancelAtPeriodEnd: true },
  });
  const periodStillValid =
    !subscription?.currentPeriodEnd || subscription.currentPeriodEnd.getTime() > Date.now();
  const active =
    (subscription?.status === 'active' && periodStillValid) ||
    (subscription?.cancelAtPeriodEnd === true &&
      subscription.currentPeriodEnd !== null && periodStillValid);
  const plan = getPlanConfig(active ? subscription?.plan : 'free');
  return {
    id: 'account:' + userId + ':' + period,
    limitMicros: usdToMicros(plan.aiMonthlyBudgetUsd),
    scope: 'account',
  };
}

async function budgetDefinitions(
  context: AiUsageContext | undefined,
  now = new Date(),
): Promise<BudgetDefinition[]> {
  const period = periodKey(now);
  const source = context?.source || 'app';
  const definitions: BudgetDefinition[] = [];

  if (source === 'free-tool') {
    definitions.push({
      id: 'public-free:' + period,
      limitMicros: envBudget('AI_PUBLIC_FREE_MONTHLY_BUDGET_USD', PUBLIC_FREE_FALLBACK_USD),
      scope: 'public-free',
    });
  }

  if (context?.userId) {
    definitions.push(await accountBudget(context.userId, period));
  } else if (source !== 'free-tool') {
    definitions.push({
      id: 'system-unattributed:' + period,
      limitMicros: envBudget('AI_SYSTEM_MONTHLY_BUDGET_USD', SYSTEM_FALLBACK_USD),
      scope: 'system',
    });
  }

  return definitions;
}

function reservationCost(params: {
  provider: ProviderId;
  model: string;
  promptChars: number;
  maxOutputTokens: number;
}): number {
  // Conservative pre-call estimate: one input token per character to cover
  // multilingual prompts (including Arabic/CJK) where chars/token may be high;
  // reserve the full output allowance plus a 1.5x safety margin.
  const estimate = estimateAiCost({
    provider: params.provider,
    model: params.model,
    requestedModel: params.model,
    inputTokens: Math.max(1, params.promptChars),
    outputTokens: Math.max(1, params.maxOutputTokens),
    inputChars: params.promptChars,
    outputChars: 0,
  });
  if (estimate.costMethod === 'unpriced_model' || estimate.estimatedCostMicros == null) {
    throw new AIUnavailableError('not_configured', 'This AI model has no approved cost entry.');
  }
  return Math.ceil(estimate.estimatedCostMicros * RESERVATION_SAFETY_FACTOR);
}

export async function reserveAiSpend(params: {
  context?: AiUsageContext;
  provider: ProviderId;
  model: string;
  promptChars: number;
  maxOutputTokens?: number;
}): Promise<AiSpendReservation> {
  const maxOutputTokens = Math.max(1, Math.min(16_384, Math.floor(params.maxOutputTokens ?? 1024)));
  const reserveMicros = reservationCost({
    provider: params.provider,
    model: params.model,
    promptChars: params.promptChars,
    maxOutputTokens,
  });
  const budgets = await budgetDefinitions(params.context);
  if (budgets.length === 0) {
    throw new AIUnavailableError('quota', 'No AI spending budget is available.', 429);
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const ids = await prisma.$transaction(async (tx) => {
        const reservationIds: string[] = [];
        for (const budget of budgets) {
          let current = await tx.aiSpendBudget.upsert({
            where: { id: budget.id },
            create: {
              id: budget.id,
              budgetMicros: budget.limitMicros,
              reservedMicros: 0,
              spentMicros: 0,
            },
            update: { budgetMicros: budget.limitMicros },
          });

          // A process may die after reserving but before settlement. After the
          // maximum provider deadline, conservatively move the held amount to
          // spent so one orphan cannot lock an account budget forever.
          const staleBefore = new Date(Date.now() - STALE_RESERVATION_TTL_MS);
          const stale = await tx.aiSpendReservation.findMany({
            where: { budgetId: budget.id, status: 'reserved', createdAt: { lt: staleBefore } },
            select: { id: true, reservedMicros: true },
          });
          for (const old of stale) {
            const expired = await tx.aiSpendReservation.updateMany({
              where: { id: old.id, status: 'reserved' },
              data: { status: 'expired', actualMicros: old.reservedMicros, settledAt: new Date() },
            });
            if (expired.count > 0) {
              current = await tx.aiSpendBudget.update({
                where: { id: budget.id },
                data: {
                  reservedMicros: { decrement: old.reservedMicros },
                  spentMicros: { increment: old.reservedMicros },
                },
              });
            }
          }

          if (current.spentMicros + current.reservedMicros + reserveMicros > budget.limitMicros) {
            throw new AIBudgetExceededError(budget.scope);
          }

          await tx.aiSpendBudget.update({
            where: { id: budget.id },
            data: { reservedMicros: { increment: reserveMicros } },
          });

          const reservation = await tx.aiSpendReservation.create({
            data: {
              budgetId: budget.id,
              reservedMicros: reserveMicros,
              status: 'reserved',
            },
            select: { id: true },
          });
          reservationIds.push(reservation.id);
        }
        return reservationIds;
      }, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 5_000,
        timeout: 10_000,
      });

      return {
        ids,
        provider: params.provider,
        requestedModel: params.model,
        reservedMicros: reserveMicros,
        promptChars: params.promptChars,
        maxOutputTokens,
      };
    } catch (error) {
      const code = typeof error === 'object' && error && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
      if ((code === 'P2034' || code === 'P2002') && attempt < 2) continue;
      throw error;
    }
  }

  throw new AIUnavailableError('transient', 'AI budget reservation could not be completed.');
}

export async function settleAiSpend(
  reservation: AiSpendReservation,
  params: { result?: GenerateResult; errorKind?: AIErrorKind },
): Promise<void> {
  if (!reservation.ids.length) return;

  let actualMicros: number;
  if (params.result) {
    const usage = params.result.usage;
    const estimated = estimateAiCost({
      provider: params.result.provider,
      model: params.result.model || reservation.requestedModel,
      requestedModel: reservation.requestedModel,
      inputTokens: usage?.inputTokens ?? Math.max(1, reservation.promptChars),
      outputTokens: usage?.outputTokens ?? params.result.text.length,
      inputChars: reservation.promptChars,
      outputChars: params.result.text.length,
    });
    actualMicros = estimated.estimatedCostMicros ?? reservation.reservedMicros;
  } else if (params.errorKind === 'invalid' || params.errorKind === 'not_configured' || params.errorKind === 'bad_request') {
    actualMicros = 0;
  } else {
    // A timeout/network failure may happen after the provider generated output.
    // Keep the full conservative reservation to avoid undercounting billable work.
    actualMicros = reservation.reservedMicros;
  }

  try {
    await prisma.$transaction(async (tx) => {
      for (const id of reservation.ids) {
        const current = await tx.aiSpendReservation.findUnique({
          where: { id },
          select: { id: true, budgetId: true, reservedMicros: true, status: true },
        });
        if (!current || current.status !== 'reserved') continue;

        const changed = await tx.aiSpendReservation.updateMany({
          where: { id, status: 'reserved' },
          data: { status: 'settled', actualMicros, settledAt: new Date() },
        });
        if (changed.count === 0) continue;

        await tx.aiSpendBudget.update({
          where: { id: current.budgetId },
          data: {
            reservedMicros: { decrement: current.reservedMicros },
            spentMicros: { increment: actualMicros },
          },
        });
      }
    }, {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5_000,
      timeout: 10_000,
    });
  } catch (error) {
    // Fail safe: a failed settlement leaves the reservation counted as reserved,
    // preventing further spend until an operator reconciles the database row.
    const code = typeof error === 'object' && error && 'code' in error
      ? String((error as { code?: unknown }).code ?? 'unknown')
      : 'unknown';
    console.error('[ai-budget] settlement failed; reservation remains held:', code);
  }
}

export function getAiBudgetPeriodKey(now = new Date()): string {
  return periodKey(now);
}
