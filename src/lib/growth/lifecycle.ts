/**
 * Opportunity lifecycle — pure, deterministic, fully unit-tested.
 *
 * Identity:  stable key = scope + category + action + target, so the same
 *            condition detected twice updates one row (never duplicates).
 * States:    NEW → SEEN → IN_PROGRESS → COMPLETED, with SNOOZED / DISMISSED
 *            / EXPIRED side transitions. COMPLETED and DISMISSED are terminal
 *            for user actions; only a genuine re-detection reactivates a row
 *            (EXPIRED → NEW, or field refresh preserving terminal status).
 * Priority:  priorityScore = round(impact × confidenceWeight / effortDivisor),
 *            0–100, bucketed to critical/high/medium/low. Transparent and
 *            deterministic — NOT scientifically exact; the UI says so.
 */

import type { GrowthCategory, GrowthActionType, GrowthEffort, GrowthPriority } from './types';

export const OPPORTUNITY_STATUSES = [
  'NEW',
  'SEEN',
  'SNOOZED',
  'IN_PROGRESS',
  'COMPLETED',
  'DISMISSED',
  'EXPIRED',
] as const;

export type OpportunityStatus = (typeof OPPORTUNITY_STATUSES)[number];

export const TERMINAL_STATUSES: ReadonlySet<OpportunityStatus> = new Set(['COMPLETED', 'DISMISSED']);

/**
 * Allowed user/refresh transitions. Anything absent is rejected with 400.
 * EXPIRE is refresh-only; user actions never set EXPIRED directly.
 */
const TRANSITIONS: Record<OpportunityStatus, ReadonlyArray<OpportunityStatus>> = {
  NEW: ['SEEN', 'IN_PROGRESS', 'SNOOZED', 'DISMISSED', 'EXPIRED'],
  SEEN: ['IN_PROGRESS', 'SNOOZED', 'DISMISSED', 'EXPIRED'],
  // SNOOZED → SNOOZED allows extending a snooze without waking the item first.
  SNOOZED: ['NEW', 'SNOOZED', 'IN_PROGRESS', 'DISMISSED', 'EXPIRED'],
  IN_PROGRESS: ['COMPLETED', 'DISMISSED'],
  COMPLETED: [],
  DISMISSED: [],
  EXPIRED: ['NEW'],
};

export function isOpportunityStatus(value: string): value is OpportunityStatus {
  return (OPPORTUNITY_STATUSES as readonly string[]).includes(value);
}

export function canTransition(from: OpportunityStatus, to: OpportunityStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(from: OpportunityStatus, to: OpportunityStatus): void {
  if (!canTransition(from, to)) {
    throw new Error(`Invalid opportunity transition: ${from} → ${to}`);
  }
}

// ── Identity ────────────────────────────────────────────────────────────────

export interface IdentityParts {
  siteId: string | null;
  category: GrowthCategory;
  actionType: GrowthActionType;
  targetKind: string | null;
  /** Stable target: article/campaign id, keyword text, or URL. */
  target: string | null;
  /** Final fallback when nothing stable exists (already-suffixed detector id). */
  fallbackId: string;
}

function slugifyTarget(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'untargeted';
}

/**
 * Deterministic identity. Same scope + category + action + target always
 * yields the same key, so refresh upserts instead of duplicating.
 */
export function buildOpportunityKey(parts: IdentityParts): string {
  const scope = parts.siteId ?? 'global';
  const target = parts.target && parts.target.trim().length > 0
    ? slugifyTarget(parts.target)
    : slugifyTarget(parts.fallbackId);
  return [scope, parts.category, parts.actionType, parts.targetKind ?? 'none', target].join(':');
}

// ── Priority ────────────────────────────────────────────────────────────────

const CONFIDENCE_WEIGHT: Record<string, number> = { high: 1, medium: 0.8, low: 0.6 };
const EFFORT_DIVISOR: Record<GrowthEffort, number> = { low: 1, medium: 1.25, high: 1.6 };

/**
 * priorityScore = round(impact × confidenceWeight / effortDivisor), clamped
 * 0–100. Unknown confidence/effort degrade gracefully to medium/low cost.
 */
export function priorityScoreFor(impact: number, confidence: string, effort: GrowthEffort): number {
  const safeImpact = Number.isFinite(impact) ? Math.max(0, Math.min(100, impact)) : 0;
  const w = CONFIDENCE_WEIGHT[confidence] ?? CONFIDENCE_WEIGHT.medium;
  const d = EFFORT_DIVISOR[effort] ?? EFFORT_DIVISOR.medium;
  return Math.max(0, Math.min(100, Math.round((safeImpact * w) / d)));
}

export function priorityForScore(score: number): GrowthPriority {
  if (score >= 75) return 'critical';
  if (score >= 55) return 'high';
  if (score >= 35) return 'medium';
  return 'low';
}

export const EFFORT_ORDER: Record<GrowthEffort, number> = { low: 0, medium: 1, high: 2 };

// ── Queue visibility ────────────────────────────────────────────────────────

/**
 * Whether a row belongs in the active queue right now. Snoozed rows return
 * only once their time arrives (the refresh job flips due rows to NEW).
 */
export function isActiveForQueue(status: OpportunityStatus, snoozedUntil: Date | null, now: Date = new Date()): boolean {
  if (status === 'NEW' || status === 'SEEN' || status === 'IN_PROGRESS') return true;
  if (status === 'SNOOZED') return snoozedUntil !== null && snoozedUntil.getTime() <= now.getTime();
  return false;
}

// ── Upsert decision (pure; store.ts executes it) ────────────────────────────

export type UpsertDecision = 'create' | 'refresh' | 'reactivate' | 'preserve';

/**
 * What a fresh detection means for an existing row:
 *  - none → create
 *  - NEW/SEEN → refresh mutable fields + lastSeenAt
 *  - SNOOZED → refresh fields; reactivate to NEW when the snooze has lapsed
 *  - IN_PROGRESS → refresh fields only (never yank work away)
 *  - COMPLETED/DISMISSED → refresh fields only (never resurrect silently)
 *  - EXPIRED → reactivate to NEW (condition genuinely present again)
 */
export function decideUpsert(
  existingStatus: OpportunityStatus | null,
  snoozedUntil: Date | null,
  now: Date = new Date(),
): UpsertDecision {
  if (existingStatus === null) return 'create';
  if (existingStatus === 'EXPIRED') return 'reactivate';
  if (existingStatus === 'SNOOZED') {
    return snoozedUntil !== null && snoozedUntil.getTime() > now.getTime() ? 'preserve' : 'reactivate';
  }
  if (existingStatus === 'IN_PROGRESS' || existingStatus === 'COMPLETED' || existingStatus === 'DISMISSED') {
    return 'preserve';
  }
  return 'refresh';
}

// ── Snooze presets ──────────────────────────────────────────────────────────

export const SNOOZE_PRESETS = ['later-today', 'tomorrow', 'in-3-days', 'next-week'] as const;
export type SnoozePreset = (typeof SNOOZE_PRESETS)[number];

const PRESET_HOURS: Record<SnoozePreset, number> = {
  'later-today': 8,
  tomorrow: 24,
  'in-3-days': 72,
  'next-week': 168,
};

/** Max snooze horizon: 30 days. */
export const MAX_SNOOZE_DAYS = 30;

export function resolveSnoozedUntil(preset: SnoozePreset, now: Date = new Date()): Date {
  return new Date(now.getTime() + PRESET_HOURS[preset] * 3_600_000);
}

export interface SnoozeRequest {
  snoozePreset?: SnoozePreset;
  snoozedUntil?: string;
}

/** Validate a snooze request and resolve the absolute time. Pure; throws on invalid. */
export function resolveActionSnooze(input: SnoozeRequest, now: Date = new Date()): Date {
  if (input.snoozePreset) {
    if (!isSnoozePreset(input.snoozePreset)) throw new Error('Invalid snooze preset');
    return resolveSnoozedUntil(input.snoozePreset, now);
  }
  if (input.snoozedUntil) {
    const at = new Date(input.snoozedUntil);
    if (Number.isNaN(at.getTime())) throw new Error('Invalid snoozedUntil datetime');
    if (at.getTime() <= now.getTime()) throw new Error('snoozedUntil must be in the future');
    if (at.getTime() - now.getTime() > MAX_SNOOZE_DAYS * 86_400_000) {
      throw new Error(`snoozedUntil is too far ahead (max ${MAX_SNOOZE_DAYS} days)`);
    }
    return at;
  }
  throw new Error('snooze requires a preset or snoozedUntil');
}

export function isSnoozePreset(value: string): value is SnoozePreset {
  return (SNOOZE_PRESETS as readonly string[]).includes(value);
}

export const DISMISS_REASONS = [
  'not-relevant',
  'already-handled',
  'too-difficult',
  'not-now',
  'incorrect',
  'other',
] as const;

export function isDismissReason(value: string): boolean {
  return (DISMISS_REASONS as readonly string[]).includes(value);
}
