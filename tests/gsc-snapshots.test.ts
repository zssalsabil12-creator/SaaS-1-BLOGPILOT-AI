import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { normalizeSnapshotRow, upsertSnapshotRows } from '@/lib/gsc-sync';
import { buildHistoryOpportunities, matchPageToArticle } from '@/lib/growth/gsc-history';
import { persistDetectionResults } from '@/lib/growth/opportunity-store';

// Phase 4 snapshot regression tests (real SQLite dev DB).
// Temp users/sites only; cascade-deleted in `finally`.

function daysAgo(n: number): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - n));
}

describe('snapshot normalization', () => {
  it('rejects malformed rows instead of storing zeros', () => {
    const base = { keys: ['q'], clicks: 10, impressions: 100, ctr: 0.1, position: 5 };
    expect(normalizeSnapshotRow(base, daysAgo(3), 'query', 'q', 1)).not.toBeNull();
    expect(normalizeSnapshotRow({ ...base, clicks: -1 }, daysAgo(3), 'query', 'q', 1)).toBeNull();
    expect(normalizeSnapshotRow({ ...base, ctr: 1.5 }, daysAgo(3), 'query', 'q', 1)).toBeNull();
    expect(normalizeSnapshotRow({ ...base, position: 0 }, daysAgo(3), 'query', 'q', 1)).toBeNull();
    expect(normalizeSnapshotRow(base, daysAgo(3), 'query', '', 1)).toBeNull();
    expect(normalizeSnapshotRow({ ...base, clicks: Number.NaN }, daysAgo(3), 'query', 'q', 1)).toBeNull();
  });
});

describe('matchPageToArticle', () => {
  const articles = [
    { id: 'a1', slug: 'best-espresso', publishedUrl: 'https://example.com/best-espresso' },
    { id: 'a2', slug: 'guide', publishedUrl: null },
  ];
  it('matches exact published URLs, then site+slug, else null', () => {
    expect(matchPageToArticle('https://example.com/best-espresso/', 'https://example.com', articles)).toBe('a1');
    expect(matchPageToArticle('https://example.com/guide', 'https://example.com', articles)).toBe('a2');
    expect(matchPageToArticle('https://example.com/unknown', 'https://example.com', articles)).toBeNull();
  });
});

describe('snapshot persistence (real sqlite, temp users)', () => {
  it('upserts idempotently, isolates tenants, filters by date', async () => {
    const u1 = await prisma.user.create({ data: { email: `p4a-${Date.now()}@t.dev`, passwordHash: 'x' } });
    const u2 = await prisma.user.create({ data: { email: `p4b-${Date.now()}@t.dev`, passwordHash: 'x' } });
    try {
      const s1 = await prisma.connectedSite.create({
        data: { userId: u1.id, name: 'S1', url: 'https://example.com', platform: 'WordPress', gscProperty: 'sc-https://example.com/' },
      });
      const rows = [
        { date: daysAgo(18), dimension: 'query', key: 'espresso', windowDays: 1, clicks: 10, impressions: 100, ctr: 0.1, position: 5 },
        { date: daysAgo(17), dimension: 'query', key: 'espresso', windowDays: 1, clicks: 12, impressions: 110, ctr: 0.109, position: 4.5 },
        { date: daysAgo(18), dimension: 'page', key: 'https://example.com/guide', windowDays: 1, clicks: 5, impressions: 50, ctr: 0.1, position: 8 },
      ];
      const r1 = await upsertSnapshotRows(u1.id, s1.id, rows);
      expect(r1).toEqual({ inserted: 3, updated: 0, unchanged: 0 });

      const r2 = await upsertSnapshotRows(u1.id, s1.id, rows);
      expect(r2).toEqual({ inserted: 0, updated: 0, unchanged: 3 });

      const changed = [{ ...rows[0], clicks: 99 }];
      const r3 = await upsertSnapshotRows(u1.id, s1.id, changed);
      expect(r3).toEqual({ inserted: 0, updated: 1, unchanged: 0 });

      // Tenant isolation: identical key under another user is a separate row.
      const s2 = await prisma.connectedSite.create({
        data: { userId: u2.id, name: 'S2', url: 'https://example.com', platform: 'WordPress', gscProperty: 'sc-https://example.com/' },
      });
      const r4 = await upsertSnapshotRows(u2.id, s2.id, rows);
      expect(r4.inserted).toBe(3);
      expect(await prisma.gscSnapshot.count({ where: { userId: u1.id } })).toBe(3);

      // Date filtering works off the stored day.
      const old = await prisma.gscSnapshot.count({ where: { userId: u1.id, date: { gte: daysAgo(17) } } });
      expect(old).toBe(1);
    } finally {
      await prisma.user.delete({ where: { id: u1.id } });
      await prisma.user.delete({ where: { id: u2.id } });
      expect(await prisma.gscSnapshot.count({ where: { userId: { in: [u1.id, u2.id] } } })).toBe(0);
    }
  }, 60_000);

  it('builds history opportunities from measured decline (and skips gains)', async () => {
    const u = await prisma.user.create({ data: { email: `p4c-${Date.now()}@t.dev`, passwordHash: 'x' } });
    try {
      const site = await prisma.connectedSite.create({
        data: { userId: u.id, name: 'S', url: 'https://example.com', platform: 'WordPress', gscProperty: 'sc-https://example.com/' },
      });
      const mkRows = (key: string, dim: string, prevClicks: number, curClicks: number, prevPos: number, curPos: number, imp = 600) => {
        const out = [];
        for (let ago = 27; ago >= 14; ago--) {
          out.push({ date: daysAgo(ago), dimension: dim, key, windowDays: 1, clicks: Math.round(prevClicks / 14), impressions: imp, ctr: prevClicks / 14 / imp, position: prevPos });
        }
        for (let ago = 13; ago >= 0; ago--) {
          out.push({ date: daysAgo(ago), dimension: dim, key, windowDays: 1, clicks: Math.round(curClicks / 14), impressions: imp + 20, ctr: curClicks / 14 / (imp + 20), position: curPos });
        }
        return out;
      };
      // Declining query (520 → 330 clicks, pos 4 → 11) + clean gainer
      // (pos 12 → 1, healthy CTR, no quick-win/CTR band → skipped).
      await upsertSnapshotRows(u.id, site.id, [
        ...mkRows('best espresso', 'query', 520, 330, 4, 11),
        ...mkRows('rising star', 'query', 100, 300, 12, 1, 100),
      ]);

      const { items, available } = await buildHistoryOpportunities(u.id, null);
      expect(available).toBe(true);
      const recovery = items.find((i) => i.supportingData['target'] === 'best espresso');
      expect(recovery).toBeDefined();
      expect(recovery?.category).toBe('recovery');
      expect(recovery?.confidence).toBe('high');
      expect(recovery?.supportingData['positionChange']).toBeCloseTo(7, 0);
      expect(recovery?.supportingData['dataWindow']).toBe('28d');
      // Gains are skipped: action queue, not analytics.
      expect(items.find((i) => i.supportingData['target'] === 'rising star')).toBeUndefined();
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
    }
  }, 60_000);

  it('never resurrects completed/dismissed rows via history refresh', async () => {
    const u = await prisma.user.create({ data: { email: `p4d-${Date.now()}@t.dev`, passwordHash: 'x' } });
    try {
      const site = await prisma.connectedSite.create({
        data: { userId: u.id, name: 'S', url: 'https://example.com', platform: 'WordPress', gscProperty: 'sc-https://example.com/' },
      });
      const rows = [];
      for (let ago = 27; ago >= 14; ago--) {
        rows.push({ date: daysAgo(ago), dimension: 'query', key: 'old term', windowDays: 1, clicks: 40, impressions: 600, ctr: 40 / 600, position: 4 });
      }
      for (let ago = 13; ago >= 0; ago--) {
        rows.push({ date: daysAgo(ago), dimension: 'query', key: 'old term', windowDays: 1, clicks: 20, impressions: 620, ctr: 20 / 620, position: 11 });
      }
      await upsertSnapshotRows(u.id, site.id, rows);

      const first = await buildHistoryOpportunities(u.id, site.id);
      expect(first.items.length).toBeGreaterThan(0);
      const toDetected = first.items.map((i) => ({
        id: i.id,
        title: i.title,
        category: i.category,
        priority: i.priority,
        impact: i.impact,
        confidence: i.confidence,
        effort: i.effort,
        explanation: i.explanation,
        supportingData: i.supportingData,
        recommendedAction: i.recommendedAction,
        actionType: i.actionType,
        actionLabel: i.actionLabel,
        targetId: i.targetId,
        targetKind: i.targetKind,
        factors: i.factors,
        isEstimate: i.isEstimate,
        source: i.source,
      }));
      const s1 = await persistDetectionResults(u.id, site.id, toDetected);
      expect(s1.created).toBe(first.items.length);

      const row = await prisma.growthOpportunity.findFirst({ where: { userId: u.id } });
      await prisma.growthOpportunity.update({ where: { id: row!.id }, data: { status: 'COMPLETED', completedAt: new Date() } });

      const second = await buildHistoryOpportunities(u.id, site.id);
      const s2 = await persistDetectionResults(u.id, site.id, second.items);
      expect(s2.created).toBe(0);
      const after = await prisma.growthOpportunity.findFirst({ where: { id: row!.id } });
      expect(after?.status).toBe('COMPLETED');
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
    }
  }, 60_000);
});
