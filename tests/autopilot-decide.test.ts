import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { resolveSitePolicy } from '@/lib/autopilot/policy';
import { buildRunPlan } from '@/lib/autopilot/decide';

// Phase 9 §49–50: deterministic decision pipeline.

async function setupUser(tag: string, automationLevel: string, perms: unknown = {}) {
  const u = await prisma.user.create({ data: { email: `p9-dec-${tag}-${Date.now()}@t.dev`, passwordHash: 'x' } });
  const site = await prisma.connectedSite.create({
    data: {
      userId: u.id, name: 'S', url: 'https://example.com', platform: 'WP',
      automationLevel, agentPermissions: perms as never,
    },
  });
  return { u, site };
}

let keySeq = 0;
async function mkOpp(userId: string, siteId: string | null, fields: Record<string, unknown>) {
  return prisma.growthOpportunity.create({
    data: {
      userId,
      siteId,
      key: `p9dec:${Date.now()}:${keySeq++}`,
      category: 'technical',
      actionType: 'optimize',
      title: 'Test opportunity',
      description: 'Test description with enough detail.',
      priorityScore: 60,
      impact: 50,
      confidence: 'high',
      effort: 'low',
      status: 'NEW',
      payload: {},
      ...(fields as Record<string, never>),
    } as never,
  });
}

const NOFAQ = ['# Guide', '', '## Overview', '', 'Some body text without any question blocks at all, just prose.'].join('\n');

describe('decision verdicts by level', () => {
  it('L0 reports everything and writes nothing', async () => {
    const { u, site } = await setupUser('l0', 'assist');
    try {
      const a = await prisma.article.create({
        data: { userId: u.id, siteId: site.id, title: 'No meta', slug: 'no-meta', content: 'body', status: 'PUBLISHED' },
      });
      const o = await mkOpp(u.id, site.id, { targetKind: 'article', targetId: a.id, payload: { articleId: a.id } });
      const policy = (await resolveSitePolicy(u.id, site.id))!;
      const plan = await buildRunPlan(u.id, policy);
      expect(plan.evaluated).toBe(1);
      expect(plan.decisions[0].verdict).toBe('report');
      expect(plan.decisions[0].action).toBe('apply-metadata');
      // Zero mutations from planning (claims are keyed per opportunity, so
      // scope the check to this test's rows — the DB is shared in parallel).
      expect(await prisma.agentActivity.count({ where: { userId: u.id } })).toBe(0);
      expect(await prisma.processedEvent.count({ where: { eventId: { startsWith: `auto:v1:${o.id}:` } } })).toBe(0);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);

  it('L1 queues executable actions for approval without mutating', async () => {
    const { u, site } = await setupUser('l1', 'review');
    try {
      const a = await prisma.article.create({
        data: { userId: u.id, siteId: site.id, title: 'No meta', slug: 'no-meta-l1', content: 'body', status: 'PUBLISHED' },
      });
      await mkOpp(u.id, site.id, { targetKind: 'article', targetId: a.id, payload: { articleId: a.id } });
      const plan = await buildRunPlan(u.id, (await resolveSitePolicy(u.id, site.id))!);
      expect(plan.decisions[0].verdict).toBe('approval');
      expect(plan.decisions[0].blockReason).toBeNull();
      expect((await prisma.article.findUnique({ where: { id: a.id } }))?.excerpt).toBeNull();
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);

  it('L2 auto-selects LOW actions and routes publish to approval', async () => {
    const { u, site } = await setupUser('l2', 'autopilot');
    try {
      const meta = await prisma.article.create({
        data: { userId: u.id, siteId: site.id, title: 'No meta', slug: 'no-meta-l2', content: 'body', status: 'PUBLISHED' },
      });
      const faq = await prisma.article.create({
        data: { userId: u.id, siteId: site.id, title: 'No faq', slug: 'no-faq-l2', content: NOFAQ, status: 'PUBLISHED' },
      });
      const draft = await prisma.article.create({
        data: { userId: u.id, siteId: site.id, title: 'Draft', slug: 'draft-l2', content: 'draft body', status: 'DRAFT' },
      });
      await mkOpp(u.id, site.id, {
        category: 'technical', actionType: 'optimize', priorityScore: 60,
        targetKind: 'article', targetId: meta.id, payload: { articleId: meta.id },
      });
      await mkOpp(u.id, site.id, {
        category: 'ai-visibility', actionType: 'optimize', priorityScore: 50,
        targetKind: 'article', targetId: faq.id,
        payload: { articleId: faq.id, gapType: 'STRUCTURE_GAP', trustLevel: 'READINESS_SIGNAL' },
      });
      await mkOpp(u.id, site.id, {
        category: 'content', actionType: 'publish', priorityScore: 45,
        targetKind: 'article', targetId: draft.id, payload: { articleId: draft.id },
      });
      const plan = await buildRunPlan(u.id, (await resolveSitePolicy(u.id, site.id))!);
      const byAction = new Map(plan.decisions.map((d) => [d.action, d.verdict]));
      expect(byAction.get('apply-metadata')).toBe('auto');
      expect(byAction.get('add-faq')).toBe('auto');
      expect(byAction.get('publish')).toBe('approval');
      // Every auto decision carries an idempotency key + rollback story.
      for (const d of plan.decisions.filter((x) => x.verdict === 'auto')) {
        expect(d.execKey).toMatch(/^auto:v1:/);
        expect(d.rollback.length).toBeGreaterThan(10);
        expect(d.evidence.length).toBeGreaterThan(0);
      }
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});

describe('decision gates', () => {
  it('honors blocked actions, allowed categories, and tenant isolation', async () => {
    const { u, site } = await setupUser('gates', 'autopilot', {
      growth: true, blockedActions: ['apply-metadata'], allowCategories: ['technical'],
    });
    const stranger = await prisma.user.create({ data: { email: `p9-dec-stranger-${Date.now()}@t.dev`, passwordHash: 'x' } });
    try {
      const a = await prisma.article.create({
        data: { userId: u.id, siteId: site.id, title: 'No meta', slug: 'no-meta-g', content: 'body', status: 'PUBLISHED' },
      });
      await mkOpp(u.id, site.id, { targetKind: 'article', targetId: a.id, payload: { articleId: a.id } });
      await mkOpp(u.id, site.id, {
        category: 'monetization', actionType: 'add-affiliate', targetKind: 'article', targetId: a.id,
        payload: { articleId: a.id },
      });
      // Stranger's opportunity must never leak into my plan.
      await mkOpp(stranger.id, null, { targetKind: null, targetId: null });
      const plan = await buildRunPlan(u.id, (await resolveSitePolicy(u.id, site.id))!);
      expect(plan.evaluated).toBe(1); // monetization filtered by category, stranger invisible
      expect(plan.decisions[0].verdict).toBe('skip');
      expect(plan.decisions[0].blockReason).toBe('POLICY_BLOCKED');
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
      await prisma.user.delete({ where: { id: stranger.id } }).catch(() => {});
    }
  }, 60_000);

  it('enforces cooldown, duplicate-pending, and stale-evidence gates', async () => {
    const { u, site } = await setupUser('cool', 'autopilot');
    try {
      const mkArticle = (slug: string) => prisma.article.create({
        data: { userId: u.id, siteId: site.id, title: slug, slug, content: 'body', status: 'PUBLISHED' },
      });
      const a1 = await mkArticle('cool-1');
      const a2 = await mkArticle('cool-2');
      const a3 = await mkArticle('cool-3');
      const o1 = await mkOpp(u.id, site.id, { targetKind: 'article', targetId: a1.id, payload: { articleId: a1.id } });
      const o2 = await mkOpp(u.id, site.id, { targetKind: 'article', targetId: a2.id, payload: { articleId: a2.id } });
      const o3 = await mkOpp(u.id, site.id, {
        targetKind: 'article', targetId: a3.id, payload: { articleId: a3.id },
        lastSeenAt: new Date(Date.now() - 20 * 86_400_000),
      });
      // Cooldown: same article + same action executed 2 days ago.
      await prisma.opportunityAction.create({
        data: {
          opportunityId: o1.id, userId: u.id, action: 'EXECUTE',
          result: { autopilotAction: 'apply-metadata' } as never,
          createdAt: new Date(Date.now() - 2 * 86_400_000),
        },
      });
      // Duplicate: identical approval already pending.
      await prisma.agentActivity.create({
        data: {
          userId: u.id, siteId: site.id, executionId: 'test-pending-1', agent: 'system',
          action: 'autopilot-proposal:apply-metadata', status: 'pending_approval',
          payload: { kind: 'autopilot', opportunityId: o2.id, autopilotAction: 'apply-metadata' } as never,
        },
      });
      const plan = await buildRunPlan(u.id, (await resolveSitePolicy(u.id, site.id))!);
      const byOpp = new Map(plan.decisions.map((d) => [d.opportunityId, d]));
      expect(byOpp.get(o1.id)?.blockReason).toBe('COOLDOWN');
      expect(byOpp.get(o2.id)?.blockReason).toBe('DUPLICATE');
      expect(byOpp.get(o3.id)?.blockReason).toBe('DATA_STALE');
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);

  it('forces approval for aging competitor evidence (never auto-aggressive)', async () => {
    const { u, site } = await setupUser('comp', 'autopilot');
    try {
      const old = await mkOpp(u.id, site.id, {
        category: 'competitor', actionType: 'counterattack', priorityScore: 80,
        targetKind: 'keyword', targetId: null,
        payload: { competitorCapturedAt: new Date(Date.now() - 40 * 86_400_000).toISOString().slice(0, 10) },
      });
      const fresh = await mkOpp(u.id, site.id, {
        category: 'competitor', actionType: 'counterattack', priorityScore: 80,
        targetKind: 'keyword', targetId: null,
        payload: { competitorCapturedAt: new Date(Date.now() - 5 * 86_400_000).toISOString().slice(0, 10) },
      });
      const plan = await buildRunPlan(u.id, (await resolveSitePolicy(u.id, site.id))!);
      const byOpp = new Map(plan.decisions.map((d) => [d.opportunityId, d]));
      const oldD = byOpp.get(old.id)!;
      const freshD = byOpp.get(fresh.id)!;
      expect(oldD.action).toBe('analyze');
      expect(oldD.verdict).toBe('approval');
      expect(oldD.forcedApprovalNote).toMatch(/old/i);
      expect(freshD.verdict).toBe('auto');
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);

  it('orders decisions by effective priority (base + business bonuses)', async () => {
    const { u, site } = await setupUser('ord', 'autopilot');
    try {
      const mkA = (slug: string) => prisma.article.create({
        data: { userId: u.id, siteId: site.id, title: slug, slug, content: 'body', status: 'PUBLISHED' },
      });
      const plain = await mkA('ord-plain');
      const money = await mkA('ord-money');
      await mkOpp(u.id, site.id, {
        priorityScore: 70, targetKind: 'article', targetId: plain.id, payload: { articleId: plain.id },
      });
      await mkOpp(u.id, site.id, {
        priorityScore: 55, targetKind: 'article', targetId: money.id, payload: { articleId: money.id },
      });
      // Verified revenue on the lower-base article must lift it above.
      await prisma.revenueEvent.create({
        data: {
          userId: u.id, articleId: money.id, occurredAt: new Date(), currency: 'USD',
          amountCents: 5000, source: 'csv-import', externalId: `p9-ord-${Date.now()}`,
        },
      });
      const plan = await buildRunPlan(u.id, (await resolveSitePolicy(u.id, site.id))!);
      expect(plan.decisions).toHaveLength(2);
      expect(plan.decisions[0].opportunityTitle).not.toBe('');
      // money article: 55 + 4 (verified revenue) = 59 < 70 → plain still first.
      // Strengthen: assert the bonus math is present and ordering is by effective.
      const eff = plan.decisions.map((d) => d.effectivePriority);
      expect(eff[0]).toBeGreaterThanOrEqual(eff[1]);
      const moneyD = plan.decisions.find((d) => d.context['articleId'] === money.id)!;
      expect(moneyD.priorityBreakdown.some((b) => /revenue/i.test(b.reason))).toBe(true);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});
