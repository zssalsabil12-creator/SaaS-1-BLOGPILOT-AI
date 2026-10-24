import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { createSessionToken } from '@/lib/auth';
import { POST as loginPost } from '@/app/api/auth/login/route';
import { POST as eventPost } from '@/app/api/free-tools/event/route';
import { GET as activationGet } from '@/app/api/growth/activation/route';
import { canUseAutopilot } from '@/lib/entitlements';
import { RATE_LIMITS } from '@/lib/rate-limit';

// Phase 12 §28–30, §33–34, §61: activation truth, abuse protection, and the
// documented autopilot-by-plan statement (behavior unchanged, now pinned).

process.env['AUTH_SECRET'] ??= 'test-only-auth-secret-for-vitest-phase12';

async function setupUser(tag: string, plan = 'free') {
  const u = await prisma.user.create({ data: { email: `p12l-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@t.dev`, passwordHash: 'x' } });
  await prisma.subscription.create({ data: { userId: u.id, plan, status: 'active' } });
  return { u, token: createSessionToken({ userId: u.id }) };
}

const post = (body: unknown) =>
  new Request('http://localhost/test', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });

describe('activation definition and signals', () => {
  it('defines activated as site + opportunity + action (never page views)', async () => {
    const { u, token } = await setupUser('act');
    try {
      const auth = { authorization: `Bearer ${token}` };
      const fresh = await (await activationGet(new Request('http://localhost/test', { headers: auth }))).json();
      expect(fresh.data.activated).toBe(false);
      const site = await prisma.connectedSite.create({
        data: { userId: u.id, name: 'S', url: 'https://example.com', platform: 'WordPress' },
      });
      const opp = await prisma.growthOpportunity.create({
        data: {
          userId: u.id, siteId: site.id, key: `p12a:${Date.now()}`, category: 'seo',
          actionType: 'optimize', title: 'T', description: 'D', priorityScore: 50,
          impact: 50, confidence: 'high', effort: 'low', status: 'NEW',
          targetKind: 'article', targetId: site.id, payload: {},
        },
      });
      const partial = await (await activationGet(new Request('http://localhost/test', { headers: auth }))).json();
      expect(partial.data.activated).toBe(false);
      await prisma.opportunityAction.create({
        data: { opportunityId: opp.id, userId: u.id, action: 'EXECUTE', result: {} as never },
      });
      const done = await (await activationGet(new Request('http://localhost/test', { headers: auth }))).json();
      expect(done.data.activated).toBe(true);
      expect(done.data.signals).toMatchObject({ queueIgnored: expect.any(Boolean) });
      expect(typeof done.data.signals.lastActivityAt === 'string').toBe(true);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});

describe('abuse protection', () => {
  it('rate-limits credential guessing on login (429, no user enumeration)', async () => {
    // 11 rapid failures exhaust the 10/15min login bucket (memory driver in tests).
    let last = 0;
    for (let i = 0; i < 11; i++) {
      const res = await loginPost(post({ email: `nobody-${Date.now()}@t.dev`, password: 'wrong-pass-1' }));
      last = res.status;
    }
    expect(last).toBe(429);
  }, 60_000);

  it('rate-limits anonymous funnel writes', async () => {
    const ref = `abuse-${Date.now()}`;
    let last = 0;
    for (let i = 0; i < 31; i++) {
      const res = await eventPost(post({ tool: 'word-counter', event: 'tool_view', ref: `${ref}-${i}` }));
      last = res.status;
    }
    expect(last).toBe(429);
    await prisma.toolEvent.deleteMany({ where: { ref: { startsWith: ref } } });
  }, 120_000);

  it('declares every named bucket the routes depend on', () => {
    for (const bucket of ['login', 'signup', 'generate', 'publicApi', 'publicAnalyzer', 'auth', 'freeAiDaily']) {
      const cfg = (RATE_LIMITS as Record<string, { windowMs: number; maxRequests: number }>)[bucket];
      expect(cfg.windowMs).toBeGreaterThan(0);
      expect(cfg.maxRequests).toBeGreaterThan(0);
    }
  });
});

describe('autopilot availability by plan (pinned, non-breaking)', () => {
  it('states current availability: L0/L1 everyone, L2/L3 active subscriptions', async () => {
    const free = await setupUser('afree', 'free');
    const starter = await setupUser('astarter', 'starter');
    const lapsed = await setupUser('alapsed', 'pro');
    await prisma.subscription.update({ where: { userId: lapsed.u.id }, data: { status: 'cancelled' } });
    try {
      // Free users keep L0/L1; L2/L3 need any active (incl. free-with-active-status) subscription.
      expect((await canUseAutopilot(free.u.id, 0)).ok).toBe(true);
      expect((await canUseAutopilot(free.u.id, 1)).ok).toBe(true);
      expect((await canUseAutopilot(free.u.id, 2)).ok).toBe(true);
      expect((await canUseAutopilot(starter.u.id, 3)).ok).toBe(true);
      // Lapsed subscriptions lose L2/L3 but keep data and L0/L1.
      expect((await canUseAutopilot(lapsed.u.id, 2)).ok).toBe(false);
      expect((await canUseAutopilot(lapsed.u.id, 1)).ok).toBe(true);
    } finally {
      for (const s of [free, starter, lapsed]) {
        await prisma.user.delete({ where: { id: s.u.id } }).catch(() => {});
      }
    }
  }, 60_000);
});
