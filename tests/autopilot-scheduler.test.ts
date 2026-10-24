import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { GET as cronGet } from '@/app/api/growth/autopilot/cron/route';
import { acquireRunLock, releaseRunLock } from '@/lib/autopilot/lock';

// Phase 9 §36, §54: existing cron infrastructure triggers autopilot runs
// only where explicitly allowed. CRON_SECRET gates every invocation.

process.env['AUTH_SECRET'] ??= 'test-only-auth-secret-for-vitest-autopilot-scheduler';
const TEST_CRON = 'test-cron-secret-0123456789abcdef';

const cronReq = (secret: string | null, siteId?: string) =>
  new Request(`http://localhost/api/growth/autopilot/cron${siteId ? `?siteId=${siteId}` : ''}`, {
    headers: secret === null ? {} : { authorization: `Bearer ${secret}` },
  });

describe('cron authentication', () => {
  it('rejects missing and wrong secrets before touching anything', async () => {
    const prev = process.env['CRON_SECRET'];
    try {
      process.env['CRON_SECRET'] = TEST_CRON;
      const anon = await cronGet(cronReq(null));
      expect(anon.status).toBe(401);
      const wrong = await cronGet(cronReq('wrong-secret'));
      expect(wrong.status).toBe(401);
    } finally {
      if (prev === undefined) delete process.env['CRON_SECRET'];
      else process.env['CRON_SECRET'] = prev;
    }
  });

  it('fails closed when the secret is not configured', async () => {
    const prev = process.env['CRON_SECRET'];
    try {
      delete process.env['CRON_SECRET'];
      const res = await cronGet(cronReq('anything'));
      expect(res.status).toBe(500);
    } finally {
      if (prev !== undefined) process.env['CRON_SECRET'] = prev;
    }
  });
});

describe('cron eligibility', () => {
  it('skips paused sites and non-opted-in sites without mutating', async () => {
    const u = await prisma.user.create({ data: { email: `p9-cron-${Date.now()}@t.dev`, passwordHash: 'x' } });
    try {
      const paused = await prisma.connectedSite.create({
        data: {
          userId: u.id, name: 'Paused', url: 'https://example.com/p', platform: 'WP',
          automationLevel: 'autopilot', isActive: true,
          agentPermissions: { growth: true, paused: true, pauseReason: 'test' } as never,
        },
      });
      const manual = await prisma.connectedSite.create({
        data: {
          userId: u.id, name: 'Manual', url: 'https://example.com/m', platform: 'WP',
          automationLevel: 'autopilot', isActive: true, agentPermissions: {} as never,
        },
      });
      // Third L3 site on a free-plan user (maxSites 1, owns 3) → plan gate.
      const overLimit = await prisma.connectedSite.create({
        data: {
          userId: u.id, name: 'Over', url: 'https://example.com/o', platform: 'WP',
          automationLevel: 'autopilot', isActive: true,
          agentPermissions: { growth: true } as never,
        },
      });
      // Over-limit user: free plan allows 1 site, owns 2 → plan gate skips.
      // Scoped ?siteId= ticks keep this deterministic under parallel files.
      const prev = process.env['CRON_SECRET'];
      try {
        process.env['CRON_SECRET'] = TEST_CRON;
        const pausedRes = await cronGet(cronReq(TEST_CRON, paused.id));
        expect(pausedRes.status).toBe(200);
        const pausedBody = await pausedRes.json();
        expect(pausedBody.data.results).toHaveLength(1);
        expect(pausedBody.data.results[0].ran).toBe(false);
        expect(pausedBody.data.results[0].reason).toMatch(/paused/);

        const manualRes = await cronGet(cronReq(TEST_CRON, manual.id));
        expect(manualRes.status).toBe(200);
        const manualBody = await manualRes.json();
        expect(manualBody.data.results).toHaveLength(1);
        expect(manualBody.data.results[0].ran).toBe(false);
        expect(manualBody.data.results[0].reason).toMatch(/not-opted-in/);

        const overRes = await cronGet(cronReq(TEST_CRON, overLimit.id));
        expect(overRes.status).toBe(200);
        const overBody = await overRes.json();
        expect(overBody.data.results).toHaveLength(1);
        expect(overBody.data.results[0].ran).toBe(false);
        expect(overBody.data.results[0].reason).toMatch(/plan site limit/);

        // No autopilot activity written for skipped sites.
        expect(await prisma.agentActivity.count({
          where: { userId: u.id, action: { startsWith: 'autopilot-' } },
        })).toBe(0);
      } finally {
        if (prev === undefined) delete process.env['CRON_SECRET'];
        else process.env['CRON_SECRET'] = prev;
        await prisma.connectedSite.delete({ where: { id: paused.id } }).catch(() => {});
        await prisma.connectedSite.delete({ where: { id: manual.id } }).catch(() => {});
        await prisma.connectedSite.delete({ where: { id: overLimit.id } }).catch(() => {});
      }
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 120_000);
});

describe('run locking under the scheduler', () => {
  it('a locked site reports locked:true instead of stacking runs', async () => {
    const u = await prisma.user.create({ data: { email: `p9-cronlock-${Date.now()}@t.dev`, passwordHash: 'x' } });
    try {
      const site = await prisma.connectedSite.create({
        data: {
          userId: u.id, name: 'S', url: 'https://example.com', platform: 'WP',
          automationLevel: 'autopilot', agentPermissions: { growth: true } as never,
        },
      });
      const held = await acquireRunLock(site.id);
      expect(held.acquired).toBe(true);
      try {
        const { runAutopilot } = await import('@/lib/autopilot/run');
        const report = await runAutopilot(u.id, site.id, { trigger: 'cron' });
        expect(report.locked).toBe(true);
        expect(report.evaluated).toBe(0);
      } finally {
        await releaseRunLock(site.id);
      }
      await prisma.connectedSite.delete({ where: { id: site.id } }).catch(() => {});
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});
