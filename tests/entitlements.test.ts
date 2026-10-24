import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { createSessionToken } from '@/lib/auth';
import {
  canConnectSite, canUseAutopilot, canPublish, canPublishAutomatically,
  canInviteTeam, canUseAgencyMode, canUseAdvancedReports, entitlementFor,
} from '@/lib/entitlements';
import { POST as sitesPost } from '@/app/api/sites/route';
import { POST as publishPost } from '@/app/api/articles/[id]/publish/route';
import { POST as autopilotPost } from '@/app/api/growth/autopilot/route';

// Phase 11 §12–13, §50: centralized entitlements, enforced server-side.

process.env['AUTH_SECRET'] ??= 'test-only-auth-secret-for-vitest-phase11';

async function setupUser(tag: string, plan: string, status = 'active') {
  const u = await prisma.user.create({ data: { email: `p11e-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@t.dev`, passwordHash: 'x' } });
  await prisma.subscription.create({ data: { userId: u.id, plan, status } });
  return { u, token: createSessionToken({ userId: u.id }) };
}

const post = (token: string, body: unknown, url = 'http://localhost/test') =>
  new Request(url, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

describe('entitlement matrix', () => {
  it('resolves plans, suspension, and capability flags', async () => {
    const free = await setupUser('efree', 'free');
    const cancelled = await setupUser('ecancel', 'pro', 'cancelled');
    const agency = await setupUser('eagency', 'agency');
    try {
      expect(await entitlementFor(free.u.id)).toMatchObject({ planId: 'free', suspended: false, maxSites: 1 });
      expect(await entitlementFor(cancelled.u.id)).toMatchObject({ planId: 'pro', suspended: true });
      expect((await canConnectSite(free.u.id)).ok).toBe(true);
      expect((await canPublish(cancelled.u.id)).ok).toBe(false);
      expect((await canUseAutopilot(cancelled.u.id, 2)).ok).toBe(false);
      expect((await canUseAutopilot(free.u.id, 1)).ok).toBe(true);
      expect((await canPublishAutomatically(free.u.id)).ok).toBe(false);
      expect((await canPublishAutomatically(agency.u.id)).ok).toBe(true);
      expect((await canInviteTeam(free.u.id)).ok).toBe(false);
      expect((await canUseAgencyMode(agency.u.id)).ok).toBe(true);
      expect((await canUseAgencyMode(free.u.id)).ok).toBe(false);
      expect((await canUseAdvancedReports(free.u.id)).ok).toBe(false);
    } finally {
      for (const s of [free, cancelled, agency]) {
        await prisma.user.delete({ where: { id: s.u.id } }).catch(() => {});
      }
    }
  }, 60_000);

  it('enforces maxSites at site creation (402, same message shape)', async () => {
    const { u, token } = await setupUser('esite', 'free');
    try {
      await prisma.connectedSite.create({
        data: { userId: u.id, name: 'Only', url: 'https://only.example.com', platform: 'WordPress' },
      });
      const res = await sitesPost(post(token, { name: 'Second', url: 'https://second.example.com', platform: 'WordPress' }));
      expect(res.status).toBe(402);
      const body = await res.json();
      expect(body.code).toBe('plan_limit');
      expect(body.error).toMatch(/1 site/);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);

  it('blocks publishing for lapsed subscriptions without touching content', async () => {
    const { u, token } = await setupUser('epub', 'starter', 'past_due');
    try {
      const a = await prisma.article.create({
        data: { userId: u.id, title: 'Ship', slug: `ship-${Date.now()}`, content: 'Body text here.', status: 'DRAFT' },
      });
      const res = await publishPost(post(token, {}), { params: Promise.resolve({ id: a.id }) });
      expect(res.status).toBe(402);
      expect((await prisma.article.findUnique({ where: { id: a.id } }))?.status).toBe('DRAFT');
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);

  it('blocks autopilot L2/L3 for lapsed subscriptions, allows L0/L1', async () => {
    const { u, token } = await setupUser('eauto', 'pro', 'cancelled');
    try {
      const site = await prisma.connectedSite.create({
        data: { userId: u.id, name: 'S', url: 'https://example.com', platform: 'WordPress', automationLevel: 'review' },
      });
      const l2 = await autopilotPost(post(token, { siteId: site.id, automationLevel: 'autopilot' }));
      expect(l2.status).toBe(402);
      const l1 = await autopilotPost(post(token, { siteId: site.id, automationLevel: 'review' }));
      expect(l1.status).toBe(200);
      expect((await prisma.connectedSite.findUnique({ where: { id: site.id } }))?.automationLevel).toBe('review');
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});
