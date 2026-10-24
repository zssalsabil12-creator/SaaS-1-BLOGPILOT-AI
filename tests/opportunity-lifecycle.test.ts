import { describe, expect, it } from 'vitest';
import {
  buildOpportunityKey,
  canTransition,
  decideUpsert,
  isActiveForQueue,
  priorityScoreFor,
  priorityForScore,
  resolveSnoozedUntil,
  resolveActionSnooze,
  MAX_SNOOZE_DAYS,
} from '@/lib/growth/lifecycle';

describe('buildOpportunityKey', () => {
  const base = {
    siteId: 'site1',
    category: 'seo' as const,
    actionType: 'optimize' as const,
    targetKind: 'article',
    target: 'cm123',
    fallbackId: 'seo:cm123',
  };

  it('is deterministic for the same condition', () => {
    expect(buildOpportunityKey(base)).toBe(buildOpportunityKey({ ...base }));
  });

  it('differs across site scope, category, action, and target', () => {
    const k = buildOpportunityKey(base);
    expect(buildOpportunityKey({ ...base, siteId: null })).not.toBe(k);
    expect(buildOpportunityKey({ ...base, category: 'content' })).not.toBe(k);
    expect(buildOpportunityKey({ ...base, actionType: 'refresh' })).not.toBe(k);
    expect(buildOpportunityKey({ ...base, target: 'cm999' })).not.toBe(k);
  });

  it('falls back to the detector id when no stable target exists', () => {
    const a = buildOpportunityKey({ ...base, target: null });
    const b = buildOpportunityKey({ ...base, target: null });
    expect(a).toBe(b);
    expect(buildOpportunityKey({ ...base, siteId: null, target: null }).startsWith('global:')).toBe(true);
    expect(a.startsWith('site1:')).toBe(true);
  });
});

describe('transitions', () => {
  it('allows the documented lifecycle path', () => {
    expect(canTransition('NEW', 'SEEN')).toBe(true);
    expect(canTransition('SEEN', 'IN_PROGRESS')).toBe(true);
    expect(canTransition('IN_PROGRESS', 'COMPLETED')).toBe(true);
    expect(canTransition('NEW', 'SNOOZED')).toBe(true);
    expect(canTransition('SNOOZED', 'NEW')).toBe(true);
    expect(canTransition('SNOOZED', 'SNOOZED')).toBe(true); // extend a snooze
    expect(canTransition('NEW', 'DISMISSED')).toBe(true);
  });

  it('rejects nonsensical transitions', () => {
    expect(canTransition('COMPLETED', 'NEW')).toBe(false);
    expect(canTransition('DISMISSED', 'IN_PROGRESS')).toBe(false);
    expect(canTransition('NEW', 'COMPLETED')).toBe(false);
    expect(canTransition('SEEN', 'COMPLETED')).toBe(false);
    expect(canTransition('IN_PROGRESS', 'SNOOZED')).toBe(false);
    expect(canTransition('EXPIRED', 'COMPLETED')).toBe(false);
  });
});

describe('priority engine', () => {
  it('is deterministic and documented: impact × confidence / effort', () => {
    // 80 × 1.0 / 1.0 = 80 → critical
    expect(priorityScoreFor(80, 'high', 'low')).toBe(80);
    // 80 × 0.8 / 1.25 = 51.2 → 51 → medium
    expect(priorityScoreFor(80, 'medium', 'medium')).toBe(51);
    // 80 × 0.6 / 1.6 = 30 → low
    expect(priorityScoreFor(80, 'low', 'high')).toBe(30);
  });

  it('buckets scores without false precision jumps', () => {
    expect(priorityForScore(75)).toBe('critical');
    expect(priorityForScore(74)).toBe('high');
    expect(priorityForScore(55)).toBe('high');
    expect(priorityForScore(54)).toBe('medium');
    expect(priorityForScore(35)).toBe('medium');
    expect(priorityForScore(34)).toBe('low');
  });

  it('clamps garbage inputs instead of throwing', () => {
    expect(priorityScoreFor(Number.NaN, 'bogus', 'low')).toBe(0);
    expect(priorityScoreFor(999, 'high', 'low')).toBe(100);
  });
});

describe('isActiveForQueue', () => {
  const now = new Date('2026-09-04T12:00:00Z');
  it('shows NEW/SEEN/IN_PROGRESS, hides terminal states', () => {
    expect(isActiveForQueue('NEW', null, now)).toBe(true);
    expect(isActiveForQueue('SEEN', null, now)).toBe(true);
    expect(isActiveForQueue('IN_PROGRESS', null, now)).toBe(true);
    expect(isActiveForQueue('COMPLETED', null, now)).toBe(false);
    expect(isActiveForQueue('DISMISSED', null, now)).toBe(false);
    expect(isActiveForQueue('EXPIRED', null, now)).toBe(false);
  });

  it('hides future-snoozed rows until their time arrives', () => {
    expect(isActiveForQueue('SNOOZED', new Date('2026-09-05T12:00:00Z'), now)).toBe(false);
    expect(isActiveForQueue('SNOOZED', new Date('2026-09-04T11:00:00Z'), now)).toBe(true);
    expect(isActiveForQueue('SNOOZED', null, now)).toBe(false);
  });
});

describe('decideUpsert', () => {
  const now = new Date('2026-09-04T12:00:00Z');
  it('creates on first detection', () => {
    expect(decideUpsert(null, null, now)).toBe('create');
  });
  it('refreshes NEW/SEEN without status change', () => {
    expect(decideUpsert('NEW', null, now)).toBe('refresh');
    expect(decideUpsert('SEEN', null, now)).toBe('refresh');
  });
  it('preserves work and terminal decisions (never resurrects)', () => {
    expect(decideUpsert('IN_PROGRESS', null, now)).toBe('preserve');
    expect(decideUpsert('COMPLETED', null, now)).toBe('preserve');
    expect(decideUpsert('DISMISSED', null, now)).toBe('preserve');
  });
  it('keeps future snoozes, reactivates lapsed ones and expired rows', () => {
    expect(decideUpsert('SNOOZED', new Date('2026-09-05T12:00:00Z'), now)).toBe('preserve');
    expect(decideUpsert('SNOOZED', new Date('2026-09-04T11:00:00Z'), now)).toBe('reactivate');
    expect(decideUpsert('EXPIRED', null, now)).toBe('reactivate');
  });
});

describe('snooze resolution', () => {
  const now = new Date('2026-09-04T12:00:00Z');
  it('maps presets to fixed horizons', () => {
    expect(resolveSnoozedUntil('tomorrow', now).getTime() - now.getTime()).toBe(24 * 3_600_000);
    expect(resolveSnoozedUntil('next-week', now).getTime() - now.getTime()).toBe(168 * 3_600_000);
  });
  it('rejects past and over-horizon datetimes', () => {
    expect(() => resolveActionSnooze({ kind: 'snooze', snoozedUntil: '2026-09-03T00:00:00Z' }, now)).toThrow();
    expect(() =>
      resolveActionSnooze(
        { kind: 'snooze', snoozedUntil: new Date(now.getTime() + (MAX_SNOOZE_DAYS + 1) * 86_400_000).toISOString() },
        now,
      ),
    ).toThrow();
    expect(() => resolveActionSnooze({ kind: 'snooze' }, now)).toThrow();
  });
  it('accepts a valid custom datetime', () => {
    const at = resolveActionSnooze({ kind: 'snooze', snoozedUntil: '2026-09-06T00:00:00Z' }, now);
    expect(at.toISOString()).toBe('2026-09-06T00:00:00.000Z');
  });
});
