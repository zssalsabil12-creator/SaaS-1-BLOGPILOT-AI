import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import {
  persistDetectionResults,
  listOpportunities,
  applyUserAction,
} from '@/lib/growth/opportunity-store';

// Phase 3 persistence regression test (real SQLite dev DB).
// Synthetic fixtures + temp users only; users are cascade-deleted in
// `finally`, so no rows survive the run.

const detected = [
  { id: 't1', title: 'Fix meta T1', category: 'technical', priority: 'medium', impact: 42, confidence: 'high', effort: 'low', explanation: 'why1', supportingData: { target: 'kw one' }, recommendedAction: 'do it', actionType: 'optimize', actionLabel: 'Go', targetId: null, targetKind: 'keyword', factors: [], isEstimate: true, source: 'system' },
  { id: 't2', title: 'Draft T2', category: 'content', priority: 'medium', impact: 70, confidence: 'medium', effort: 'low', explanation: 'why2', supportingData: {}, recommendedAction: 'do it', actionType: 'publish', actionLabel: 'Go', targetId: null, targetKind: null, factors: [], isEstimate: false, source: 'system' },
  { id: 't3', title: 'Recover T3', category: 'recovery', priority: 'high', impact: 80, confidence: 'high', effort: 'low', explanation: 'why3', supportingData: {}, recommendedAction: 'do it', actionType: 'refresh', actionLabel: 'Go', targetId: null, targetKind: null, factors: [], isEstimate: true, source: 'system' },
] as Parameters<typeof persistDetectionResults>[2];

describe('opportunity persistence (real sqlite, temp users)', () => {
  it('creates, dedupes, snoozes, dismisses, completes, isolates tenants', async () => {
    const u1 = await prisma.user.create({ data: { email: `p3a-${Date.now()}@t.dev`, passwordHash: 'x' } });
    const u2 = await prisma.user.create({ data: { email: `p3b-${Date.now()}@t.dev`, passwordHash: 'x' } });
    try {
      const s1 = await persistDetectionResults(u1.id, null, detected);
      expect(s1.created).toBe(3);
      expect(s1.active).toBe(3);

      const s2 = await persistDetectionResults(u1.id, null, detected);
      expect(s2.created).toBe(0);
      expect(s2.updated).toBe(3);

      const l1 = await listOpportunities(u1.id, {});
      expect(l1.items).toHaveLength(3);
      expect(l1.counts.highImpact).toBe(2);
      expect(l1.items[0].priorityScore).toBeGreaterThanOrEqual(l1.items[1].priorityScore);

      const [first, second, third] = l1.items;
      await applyUserAction(u1.id, first.id, { kind: 'snooze', snoozePreset: 'tomorrow' });
      expect((await listOpportunities(u1.id, {})).items).toHaveLength(2);

      await applyUserAction(u1.id, second.id, { kind: 'dismiss', reason: 'not-now' });
      const s3 = await persistDetectionResults(u1.id, null, detected);
      expect(s3.created).toBe(0);
      const all = await listOpportunities(u1.id, { status: 'all' });
      expect(all.items.find((i) => i.id === second.id)?.status).toBe('DISMISSED');

      await applyUserAction(u1.id, third.id, { kind: 'start' });
      const done = await applyUserAction(u1.id, third.id, { kind: 'complete' });
      expect(done.status).toBe('COMPLETED');
      expect(done.completedAt).not.toBeNull();

      await expect(applyUserAction(u2.id, third.id, { kind: 'dismiss' })).rejects.toMatchObject({ statusCode: 404 });
      await expect(applyUserAction(u1.id, third.id, { kind: 'start' })).rejects.toThrow(/Invalid opportunity transition/);

      expect(await prisma.opportunityAction.count({ where: { userId: u1.id } })).toBeGreaterThanOrEqual(6);
    } finally {
      await prisma.user.delete({ where: { id: u1.id } });
      await prisma.user.delete({ where: { id: u2.id } });
      expect(await prisma.growthOpportunity.count({ where: { userId: { in: [u1.id, u2.id] } } })).toBe(0);
    }
  }, 60_000);
});
