/**
 * Growth-opportunities cron tests — Blocker 2 closure evidence (Phase 7).
 *
 * Invariant under test: RUNNING THE SAME SCHEDULED JOB MULTIPLE TIMES MUST
 * NOT CREATE DUPLICATE BUSINESS EFFECTS.
 *
 * Covers: auth gating (503/403), first execution (A), repeat idempotency
 * (B), concurrent duplicate triggers (C/H), empty data (F), terminal-row
 * preservation (J), site scoping + 404, and per-tenant isolation.
 *
 * Real SQLite dev DB with temp users/sites; cascade-delete in `finally`.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { GET } from '@/app/api/growth/opportunities/cron/route';
import { applyUserAction, listOpportunities } from '@/lib/growth/opportunity-store';

const SECRET = 'test-cron-secret-0123456789abcdef';
let savedSecret: string | undefined;

function cronRequest(siteId?: string, bearer?: string): Request {
  const url = siteId
    ? `http://localhost/api/growth/opportunities/cron?siteId=${siteId}`
    : 'http://localhost/api/growth/opportunities/cron';
  const headers: Record<string, string> = {};
  if (bearer !== undefined) headers['authorization'] = `Bearer ${bearer}`;
  return new Request(url, { method: 'GET', headers });
}

async function seedUser(tag: string) {
  return prisma.user.create({
    data: { email: `cron-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@t.dev`, passwordHash: 'x' },
  });
}

async function seedSite(userId: string) {
  return prisma.connectedSite.create({
    data: {
      userId,
      name: 'Cron Test Site',
      url: 'https://cron-test.example.com',
      platform: 'Webhook',
      isActive: true,
    },
  });
}

async function seedWeakArticle(userId: string, siteId: string) {
  // Missing excerpt + thin content → deterministic source-2 opportunities.
  return prisma.article.create({
    data: {
      userId,
      siteId,
      title: 'Cron probe article about espresso machines',
      content: '## Intro\nShort body without much depth or structure here.',
      targetKeyword: 'espresso machines',
      status: 'draft',
    },
  });
}

beforeEach(() => {
  savedSecret = process.env['CRON_SECRET'];
  process.env['CRON_SECRET'] = SECRET;
});

afterEach(() => {
  if (savedSecret === undefined) delete process.env['CRON_SECRET'];
  else process.env['CRON_SECRET'] = savedSecret;
});

describe('growth opportunities cron auth', () => {
  it('returns 503 when CRON_SECRET is not configured', async () => {
    delete process.env['CRON_SECRET'];
    const res = await GET(cronRequest(undefined, SECRET));
    expect(res.status).toBe(503);
  });

  it('rejects missing and wrong bearer tokens', async () => {
    expect((await GET(cronRequest())).status).toBe(403);
    expect((await GET(cronRequest(undefined, 'wrong-secret-value-xyz'))).status).toBe(403);
  });

  it('returns 404 for an unknown scoped siteId', async () => {
    const res = await GET(cronRequest('nonexistent-site-id', SECRET));
    expect(res.status).toBe(404);
  });
});

describe('growth opportunities cron execution', () => {
  it('A+B. first run creates opportunities; repeat run creates none', async () => {
    const u = await seedUser('ab');
    try {
      const site = await seedSite(u.id);
      await seedWeakArticle(u.id, site.id);

      const first = await GET(cronRequest(site.id, SECRET));
      expect(first.status).toBe(200);
      const f = (await first.json()) as {
        ok: boolean;
        data: { status: string; succeeded: number; results: Array<{ ok: boolean; created: number }> };
      };
      expect(f.ok).toBe(true);
      expect(f.data.status).toBe('complete');
      expect(f.data.succeeded).toBe(1);
      expect(f.data.results[0]!.ok).toBe(true);
      expect(f.data.results[0]!.created).toBeGreaterThanOrEqual(1);

      const second = await GET(cronRequest(site.id, SECRET));
      expect(second.status).toBe(200);
      const s = (await second.json()) as {
        ok: boolean;
        data: { results: Array<{ ok: boolean; created: number; updated: number }> };
      };
      expect(s.data.results[0]!.created).toBe(0);

      // No duplicate rows: one row per opportunity key.
      const rows = await prisma.growthOpportunity.findMany({ where: { userId: u.id } });
      expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
    }
  }, 60_000);

  it('C+H. concurrent duplicate triggers never duplicate business effects', async () => {
    const u = await seedUser('ch');
    try {
      const site = await seedSite(u.id);
      await seedWeakArticle(u.id, site.id);

      const [r1, r2] = await Promise.all([
        GET(cronRequest(site.id, SECRET)),
        GET(cronRequest(site.id, SECRET)),
      ]);
      expect(r1.status).toBe(200);
      expect(r2.status).toBe(200);

      const rows = await prisma.growthOpportunity.findMany({ where: { userId: u.id } });
      expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
    }
  }, 60_000);

  it('F. empty workspace data completes without crashing', async () => {
    const u = await seedUser('f');
    try {
      const site = await seedSite(u.id);
      const res = await GET(cronRequest(site.id, SECRET));
      expect(res.status).toBe(200);
      const body = (await res.json()) as { ok: boolean; data: { succeeded: number } };
      expect(body.ok).toBe(true);
      expect(body.data.succeeded).toBe(1);
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
    }
  }, 60_000);

  it('J. terminal rows are never resurrected by scheduled runs', async () => {
    const u = await seedUser('j');
    try {
      const site = await seedSite(u.id);
      await seedWeakArticle(u.id, site.id);
      await GET(cronRequest(site.id, SECRET));

      const all = await listOpportunities(u.id, { status: 'all' });
      expect(all.items.length).toBeGreaterThan(0);
      const target = all.items[0]!;
      await applyUserAction(u.id, target.id, { kind: 'start' });
      await applyUserAction(u.id, target.id, { kind: 'complete' });

      await GET(cronRequest(site.id, SECRET));
      const after = await listOpportunities(u.id, { status: 'all' });
      expect(after.items.find((i) => i.id === target.id)?.status).toBe('COMPLETED');
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
    }
  }, 60_000);

  it('isolates tenants: one site run never touches another user', async () => {
    const u1 = await seedUser('iso1');
    const u2 = await seedUser('iso2');
    try {
      const s1 = await seedSite(u1.id);
      await seedWeakArticle(u1.id, s1.id);
      await seedSite(u2.id);

      await GET(cronRequest(s1.id, SECRET));
      expect(await prisma.growthOpportunity.count({ where: { userId: u1.id } })).toBeGreaterThan(0);
      expect(await prisma.growthOpportunity.count({ where: { userId: u2.id } })).toBe(0);
    } finally {
      await prisma.user.delete({ where: { id: u1.id } });
      await prisma.user.delete({ where: { id: u2.id } });
    }
  }, 60_000);
});
