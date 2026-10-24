/**
 * Persistent opportunity store — the Phase 3 workflow layer.
 *
 * Pipeline: existing detector → normalize (stable key + deterministic
 * priority) → upsert (dedupe by [userId, key]) → expire stale → return.
 * Terminal rows (COMPLETED/DISMISSED) are never resurrected or expired by
 * refresh; IN_PROGRESS rows keep their status while fields refresh.
 * Every read and write is tenant-scoped (userId in every query).
 */

import prisma from '@/lib/prisma';
import { getPrismaCode } from '@/lib/catch-unknown';
import type { Prisma } from '@prisma/client';
import type {
  GrowthOpportunity as DetectedOpportunity,
  GrowthCategory,
  GrowthEffort,
  GrowthPriority,
} from './types';
import {
  buildOpportunityKey,
  decideUpsert,
  priorityScoreFor,
  priorityForScore,
  isOpportunityStatus,
  assertTransition,
  resolveActionSnooze,
  isDismissReason,
  type OpportunityStatus,
  type SnoozePreset,
} from './lifecycle';

// ── DTO ─────────────────────────────────────────────────────────────────────

export interface PersistedOpportunity {
  id: string;
  key: string;
  siteId: string | null;
  title: string;
  category: GrowthCategory;
  priority: GrowthPriority;
  priorityScore: number;
  impact: number;
  confidence: 'high' | 'medium' | 'low';
  effort: GrowthEffort;
  status: OpportunityStatus;
  explanation: string;
  supportingData: Record<string, string | number | null>;
  recommendedAction: string;
  actionType: string;
  actionLabel: string;
  targetId: string | null;
  targetKind: string | null;
  factors: Array<{ name: string; value: number; max: number }>;
  isEstimate: boolean;
  source: string;
  snoozedUntil: string | null;
  snoozeCount: number;
  dismissReason: string | null;
  detectedAt: string;
  lastSeenAt: string;
  decidedAt: string | null;
  completedAt: string | null;
}

type OpportunityRow = {
  id: string;
  key: string;
  siteId: string | null;
  title: string;
  category: string;
  actionType: string;
  priority: string;
  priorityScore: number;
  impact: number;
  confidence: string;
  effort: string;
  status: string;
  description: string;
  source: string;
  targetKind: string | null;
  targetId: string | null;
  payload: unknown;
  snoozedUntil: Date | null;
  snoozeCount: number;
  dismissReason: string | null;
  detectedAt: Date;
  lastSeenAt: Date;
  decidedAt: Date | null;
  completedAt: Date | null;
};

function payloadOf(row: OpportunityRow): {
  factors: PersistedOpportunity['factors'];
  supportingData: PersistedOpportunity['supportingData'];
  recommendedAction: string;
  actionLabel: string;
  isEstimate: boolean;
} {
  const p = (row.payload ?? {}) as Record<string, unknown>;
  const factors = Array.isArray(p['factors'])
    ? (p['factors'] as PersistedOpportunity['factors']).filter(
        (f) => f && typeof f.name === 'string' && typeof f.value === 'number' && typeof f.max === 'number',
      )
    : [];
  const supportingData =
    p['supportingData'] && typeof p['supportingData'] === 'object'
      ? (p['supportingData'] as PersistedOpportunity['supportingData'])
      : {};
  return {
    factors,
    supportingData,
    recommendedAction: typeof p['recommendedAction'] === 'string' ? (p['recommendedAction'] as string) : '',
    actionLabel: typeof p['actionLabel'] === 'string' ? (p['actionLabel'] as string) : 'Open',
    isEstimate: p['isEstimate'] === true,
  };
}

export function toDTO(row: OpportunityRow): PersistedOpportunity {
  const payload = payloadOf(row);
  const status = isOpportunityStatus(row.status) ? row.status : 'NEW';
  return {
    id: row.id,
    key: row.key,
    siteId: row.siteId,
    title: row.title,
    category: row.category as GrowthCategory,
    priority: (['critical', 'high', 'medium', 'low'] as const).includes(row.priority as GrowthPriority)
      ? (row.priority as GrowthPriority)
      : 'medium',
    priorityScore: row.priorityScore,
    impact: row.impact,
    confidence: (['high', 'medium', 'low'] as const).includes(row.confidence as 'high')
      ? (row.confidence as 'high' | 'medium' | 'low')
      : 'medium',
    effort: (['low', 'medium', 'high'] as const).includes(row.effort as GrowthEffort)
      ? (row.effort as GrowthEffort)
      : 'medium',
    status,
    explanation: row.description,
    supportingData: payload.supportingData,
    recommendedAction: payload.recommendedAction,
    actionType: row.actionType,
    actionLabel: payload.actionLabel,
    targetId: row.targetId,
    targetKind: row.targetKind,
    factors: payload.factors,
    isEstimate: payload.isEstimate,
    source: row.source,
    snoozedUntil: row.snoozedUntil ? row.snoozedUntil.toISOString() : null,
    snoozeCount: row.snoozeCount,
    dismissReason: row.dismissReason,
    detectedAt: row.detectedAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
  };
}

// ── Normalize ───────────────────────────────────────────────────────────────

function normalizeDetected(item: DetectedOpportunity, siteId: string | null): {
  key: string;
  priorityScore: number;
  priority: GrowthPriority;
} {
  const target =
    item.targetId ??
    (typeof item.supportingData['target'] === 'string' ? (item.supportingData['target'] as string) : null);
  return {
    key: buildOpportunityKey({
      siteId,
      category: item.category,
      actionType: item.actionType,
      targetKind: item.targetKind,
      target,
      fallbackId: item.id,
    }),
    priorityScore: priorityScoreFor(item.impact, item.confidence, item.effort),
    priority: priorityForScore(priorityScoreFor(item.impact, item.confidence, item.effort)),
  };
}

function mutableFields(item: DetectedOpportunity, norm: { priorityScore: number; priority: GrowthPriority }) {
  // Detector values are JSON-safe by construction (strings, numbers,
  // booleans, null, plain arrays/objects) — the cast only satisfies Prisma's
  // invariant Json input type, which structural typing cannot prove.
  const payload = {
    factors: item.factors,
    supportingData: item.supportingData,
    recommendedAction: item.recommendedAction,
    actionLabel: item.actionLabel,
    isEstimate: item.isEstimate,
  } as unknown as Prisma.InputJsonValue;
  return {
    category: item.category,
    actionType: item.actionType,
    title: item.title.slice(0, 500),
    description: item.explanation.slice(0, 4000),
    priority: norm.priority,
    priorityScore: norm.priorityScore,
    impact: Math.max(0, Math.min(100, Math.round(item.impact))),
    confidence: item.confidence,
    effort: item.effort,
    source: item.source,
    targetKind: item.targetKind,
    targetId: item.targetId,
    payload,
  };
}

// ── Refresh pipeline ────────────────────────────────────────────────────────

export interface RefreshSummary {
  created: number;
  updated: number;
  reactivated: number;
  expired: number;
  active: number;
}

export async function persistDetectionResults(
  userId: string,
  siteId: string | null,
  detected: DetectedOpportunity[],
  options: { expireMissing?: boolean } = {},
): Promise<RefreshSummary> {
  const now = new Date();
  const seenKeys = new Set<string>();
  let created = 0;
  let updated = 0;
  let reactivated = 0;

  // Dedupe within a single detection run (same key twice → keep highest impact).
  const byKey = new Map<string, DetectedOpportunity>();
  for (const item of detected) {
    const norm = normalizeDetected(item, siteId);
    const prev = byKey.get(norm.key);
    if (!prev || item.impact > prev.impact) byKey.set(norm.key, item);
  }

  for (const [itemKey, item] of byKey) {
    seenKeys.add(itemKey);
    const norm = normalizeDetected(item, siteId);
    const existing = await prisma.growthOpportunity.findUnique({
      where: { userId_key: { userId, key: itemKey } },
    });
    const decision = decideUpsert(
      existing && isOpportunityStatus(existing.status) ? existing.status : null,
      existing?.snoozedUntil ?? null,
      now,
    );

    if (decision === 'create') {
      try {
        const row = await prisma.growthOpportunity.create({
          data: {
            userId,
            siteId,
            key: itemKey,
            ...mutableFields(item, norm),
            lastSeenAt: now,
          },
        });
        await logAction(userId, row.id, 'REFRESH', null, 'NEW', { created: true });
        created += 1;
      } catch (err) {
        if (getPrismaCode(err) !== 'P2002') throw err;
        // Lost a create race (concurrent refresh + scheduled cron for the same
        // tenant): the row now exists, so fall back to a refresh update. The
        // unique [userId, key] constraint is the arbiter — no duplicates.
        const raced = await prisma.growthOpportunity.findUnique({
          where: { userId_key: { userId, key: itemKey } },
        });
        if (raced) {
          await prisma.growthOpportunity.update({
            where: { id: raced.id },
            data: { ...mutableFields(item, norm), lastSeenAt: now },
          });
          updated += 1;
        }
        // Else the row vanished between the race and the re-read: nothing to do.
      }
    } else if (decision === 'reactivate') {
      await prisma.growthOpportunity.update({
        where: { id: existing!.id },
        data: {
          ...mutableFields(item, norm),
          status: 'NEW',
          snoozedUntil: null,
          dismissReason: null,
          decidedAt: null,
          completedAt: null,
          detectedAt: now,
          lastSeenAt: now,
        },
      });
      await logAction(userId, existing!.id, 'REFRESH', existing!.status, 'NEW', { reactivated: true });
      reactivated += 1;
    } else {
      // 'refresh' (NEW/SEEN) and 'preserve' (SNOOZED/IN_PROGRESS/terminal):
      // fields + lastSeenAt update; status untouched.
      await prisma.growthOpportunity.update({
        where: { id: existing!.id },
        data: { ...mutableFields(item, norm), lastSeenAt: now },
      });
      updated += 1;
    }
  }

  let expired = 0;
  if (options.expireMissing !== false) {
    // Expire active rows the detector no longer reports (same scope only).
    // Terminal rows and IN_PROGRESS work are never auto-expired.
    const scopeWhere = siteId === null || siteId === undefined
      ? { userId }
      : { userId, OR: [{ siteId }, { siteId: null }] };
    const candidates = await prisma.growthOpportunity.findMany({
      where: { ...scopeWhere, status: { in: ['NEW', 'SEEN', 'SNOOZED'] } },
      select: { id: true, key: true, status: true },
    });
    for (const row of candidates) {
      if (seenKeys.has(row.key)) continue;
      await prisma.growthOpportunity.update({
        where: { id: row.id },
        data: { status: 'EXPIRED', decidedAt: now },
      });
      await logAction(userId, row.id, 'EXPIRE', row.status, 'EXPIRED', { reason: 'absent-from-detection' });
      expired += 1;
    }
  }

  const scopeWhere = siteId === null || siteId === undefined
    ? { userId }
    : { userId, OR: [{ siteId }, { siteId: null }] };
  const active = await prisma.growthOpportunity.count({
    where: {
      ...scopeWhere,
      OR: [
        { status: { in: ['NEW', 'SEEN', 'IN_PROGRESS'] } },
        { status: 'SNOOZED', snoozedUntil: { lte: now } },
      ],
    },
  });

  return { created, updated, reactivated, expired, active };
}

async function logAction(
  userId: string,
  opportunityId: string,
  action: string,
  fromStatus: string | null,
  toStatus: string | null,
  result?: Prisma.InputJsonValue,
  error?: string,
): Promise<void> {
  await prisma.opportunityAction.create({
    data: { userId, opportunityId, action, fromStatus, toStatus, result: result ?? undefined, error: error ?? null },
  }).catch((err) => console.error('[opportunities] failed to log action:', err));
}

/** Shared by the one-click execute route to audit EXECUTE outcomes. */
export async function logExecuteAction(
  userId: string,
  opportunityId: string | null,
  succeeded: boolean,
  result?: Prisma.InputJsonValue,
  error?: string,
): Promise<void> {
  if (!opportunityId) return;
  const row = await prisma.growthOpportunity.findFirst({
    where: { id: opportunityId, userId },
    select: { id: true, status: true },
  });
  if (!row) return; // never leak or log foreign rows
  await logAction(userId, row.id, 'EXECUTE', row.status, row.status, result, error);
}

// ── List ────────────────────────────────────────────────────────────────────

export type OpportunityListStatus = 'active' | 'all' | OpportunityStatus;
export type OpportunitySort = 'priority' | 'impact' | 'newest' | 'effort';

export interface ListOptions {
  siteId?: string | null;
  status?: OpportunityListStatus;
  category?: GrowthCategory | 'all';
  sort?: OpportunitySort;
  limit?: number;
  offset?: number;
}

export interface OpportunityCounts {
  byStatus: Record<string, number>;
  byCategory: Record<string, number>;
  highImpact: number;
  newCount: number;
  inProgress: number;
  completed: number;
  snoozed: number;
}

const STALE_AFTER_MS = 6 * 3_600_000;

function scopeWhere(siteId?: string | null) {
  if (siteId === undefined) return {};
  if (siteId === null) return { siteId: null };
  return { OR: [{ siteId }, { siteId: null }] };
}

export async function listOpportunities(
  userId: string,
  opts: ListOptions = {},
): Promise<{ items: PersistedOpportunity[]; counts: OpportunityCounts; stale: boolean; total: number }> {
  const now = new Date();
  const status = opts.status ?? 'active';
  const sort = opts.sort ?? 'priority';
  const limit = Math.max(1, Math.min(100, opts.limit ?? 50));
  const offset = Math.max(0, opts.offset ?? 0);
  const scope = scopeWhere(opts.siteId);

  let statusWhere: Record<string, unknown>;
  if (status === 'all') {
    statusWhere = {};
  } else if (status === 'active') {
    statusWhere = {
      OR: [
        { status: { in: ['NEW', 'SEEN', 'IN_PROGRESS'] } },
        { status: 'SNOOZED', snoozedUntil: { lte: now } },
      ],
    };
  } else {
    statusWhere = { status };
  }

  const categoryWhere = opts.category && opts.category !== 'all' ? { category: opts.category } : {};
  const where = { userId, ...scope, ...statusWhere, ...categoryWhere };

  const orderBy =
    sort === 'impact'
      ? [{ impact: 'desc' as const }, { detectedAt: 'desc' as const }]
      : sort === 'newest'
        ? [{ detectedAt: 'desc' as const }]
        : [{ priorityScore: 'desc' as const }, { detectedAt: 'desc' as const }];

  const [rows, total, byStatus, activeScope] = await Promise.all([
    prisma.growthOpportunity.findMany({ where, orderBy, take: limit + 1, skip: offset }),
    prisma.growthOpportunity.count({ where }),
    prisma.growthOpportunity.groupBy({ by: ['status'], where: { userId, ...scope }, _count: { id: true } }),
    prisma.growthOpportunity.findMany({
      where: { userId, ...scope, status: { in: ['NEW', 'SEEN', 'IN_PROGRESS', 'SNOOZED'] } },
      select: { category: true, priorityScore: true, status: true },
      take: 500,
    }),
  ]);

  let items = rows.slice(0, limit).map((r) => toDTO(r as unknown as OpportunityRow));
  if (sort === 'effort') {
    const order: Record<string, number> = { low: 0, medium: 1, high: 2 };
    items = [...items].sort((a, b) => order[a.effort] - order[b.effort] || b.priorityScore - a.priorityScore);
  }

  const byStatusMap: Record<string, number> = {};
  for (const g of byStatus) byStatusMap[g.status] = g._count.id;
  const byCategory: Record<string, number> = {};
  let highImpact = 0;
  for (const r of activeScope) {
    const activeRow =
      r.status === 'NEW' || r.status === 'SEEN' || r.status === 'IN_PROGRESS' || r.status === 'SNOOZED';
    if (!activeRow) continue;
    byCategory[r.category] = (byCategory[r.category] ?? 0) + 1;
    if (r.priorityScore >= 55) highImpact += 1;
  }

  const latest = await prisma.growthOpportunity.aggregate({
    where: { userId, ...scope },
    _max: { lastSeenAt: true },
  });
  const lastSeen = latest._max.lastSeenAt?.getTime() ?? 0;
  const stale = lastSeen === 0 || Date.now() - lastSeen > STALE_AFTER_MS;

  return {
    items,
    total,
    stale,
    counts: {
      byStatus: byStatusMap,
      byCategory,
      highImpact,
      newCount: (byStatusMap['NEW'] ?? 0) + (byStatusMap['SEEN'] ?? 0),
      inProgress: byStatusMap['IN_PROGRESS'] ?? 0,
      completed: byStatusMap['COMPLETED'] ?? 0,
      snoozed: byStatusMap['SNOOZED'] ?? 0,
    },
  };
}

// ── Mutations ───────────────────────────────────────────────────────────────

export type UserActionKind = 'seen' | 'start' | 'snooze' | 'dismiss' | 'complete';

const KIND_TO_STATUS: Record<UserActionKind, OpportunityStatus> = {
  seen: 'SEEN',
  start: 'IN_PROGRESS',
  snooze: 'SNOOZED',
  dismiss: 'DISMISSED',
  complete: 'COMPLETED',
};

export interface ActionInput {
  kind: UserActionKind;
  /** Snooze preset xor absolute time. */
  snoozePreset?: SnoozePreset;
  snoozedUntil?: string;
  /** Optional dismiss reason id. */
  reason?: string;
}

export function resolveSnoozeForAction(input: ActionInput, now: Date = new Date()): Date {
  return resolveActionSnooze({ snoozePreset: input.snoozePreset, snoozedUntil: input.snoozedUntil }, now);
}

export async function applyUserAction(
  userId: string,
  opportunityId: string,
  input: ActionInput,
): Promise<PersistedOpportunity> {
  const now = new Date();
  const row = await prisma.growthOpportunity.findFirst({ where: { id: opportunityId, userId } });
  if (!row || !isOpportunityStatus(row.status)) {
    const err = new Error('Opportunity not found') as Error & { statusCode?: number };
    err.statusCode = 404;
    throw err;
  }

  const to = KIND_TO_STATUS[input.kind];
  assertTransition(row.status, to);

  if (input.kind === 'snooze') {
    const until = resolveSnoozeForAction(input, now);
    const updated = await prisma.growthOpportunity.update({
      where: { id: row.id },
      data: { status: to, snoozedUntil: until, snoozeCount: { increment: 1 }, decidedAt: now },
    });
    await logAction(userId, row.id, 'SNOOZE', row.status, to, { snoozedUntil: until.toISOString() });
    return toDTO(updated as unknown as OpportunityRow);
  }

  if (input.kind === 'dismiss') {
    if (input.reason !== undefined && !isDismissReason(input.reason)) {
      throw new Error('Invalid dismiss reason');
    }
    const updated = await prisma.growthOpportunity.update({
      where: { id: row.id },
      data: { status: to, dismissReason: input.reason ?? null, decidedAt: now },
    });
    await logAction(userId, row.id, 'DISMISS', row.status, to, input.reason ? { reason: input.reason } : undefined);
    return toDTO(updated as unknown as OpportunityRow);
  }

  const updated =
    to === 'COMPLETED'
      ? await prisma.growthOpportunity.update({
          where: { id: row.id },
          data: { status: to, decidedAt: now, completedAt: now },
        })
      : await prisma.growthOpportunity.update({
          where: { id: row.id },
          data: { status: to, decidedAt: now },
        });
  await logAction(userId, row.id, input.kind.toUpperCase(), row.status, to);
  return toDTO(updated as unknown as OpportunityRow);
}
