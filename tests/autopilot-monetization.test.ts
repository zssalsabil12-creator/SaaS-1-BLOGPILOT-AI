import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { runAutopilot } from '@/lib/autopilot/run';
import { executeDecision } from '@/lib/autopilot/execute';
import { resolveSitePolicy } from '@/lib/autopilot/policy';
import { trackedUrlFor } from '@/lib/affiliate';
import type { AutopilotDecision } from '@/lib/autopilot/decide';

// Phase 9 §21, §52: monetization safety under autopilot.

async function setupUser(tag: string, automationLevel: string, perms: unknown = {}) {
  const u = await prisma.user.create({ data: { email: `p9-mon-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@t.dev`, passwordHash: 'x' } });
  const site = await prisma.connectedSite.create({
    data: {
      userId: u.id, name: 'S', url: 'https://example.com', platform: 'WP',
      automationLevel, agentPermissions: perms as never,
    },
  });
  return { u, site };
}

async function mkArticle(userId: string, siteId: string, slug: string, content: string) {
  return prisma.article.create({
    data: {
      userId, siteId, title: 'Acme Marketing Automation Compared', slug,
      targetKeyword: 'acme marketing automation', intent: 'commercial',
      content, status: 'PUBLISHED',
    },
  });
}

async function mkCampaign(userId: string, productName: string, country: string | null = null) {
  const slug = productName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
  const dest = `https://example.com/offer-${slug}`;
  const camp = await prisma.affiliateCampaign.create({
    data: { userId, name: productName, productName, affiliateUrl: dest },
  });
  if (country !== null) {
    await prisma.affiliateCampaign.update({ where: { id: camp.id }, data: { country } });
  }
  const link = await prisma.link.create({
    data: {
      userId, url: dest, urlNormalized: dest,
      affiliate: true, campaignId: camp.id,
    },
  });
  return { camp, link };
}

async function mkOpp(userId: string, siteId: string, articleId: string, priorityScore = 75) {
  return prisma.growthOpportunity.create({
    data: {
      userId, siteId, key: `p9mon:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
      category: 'monetization', actionType: 'add-affiliate',
      title: 'Monetization gap — Acme Marketing Automation Compared',
      description: 'Commercial-intent article with no matched affiliate offer.',
      priorityScore, impact: 71, confidence: 'medium', effort: 'medium',
      status: 'NEW', targetKind: 'article', targetId: articleId,
      payload: { articleId },
    },
  });
}

const CLEAN_BODY = [
  '# Acme Marketing Automation Compared',
  '',
  'Acme marketing automation promises to unify campaigns, scoring, and reporting for growing teams.',
  '',
  '## How Acme marketing automation works',
  '',
  'The platform combines email journeys, lead scoring, and revenue attribution in one dashboard teams actually open.',
].join('\n');

describe('monetization execution with a clear match', () => {
  it('L3 + grant inserts a disclosed product box (versioned + verified)', async () => {
    const { u, site } = await setupUser('match', 'autopilot', { growth: true, autoActions: ['apply-product-box'] });
    try {
      const a = await mkArticle(u.id, site.id, 'mon-match', CLEAN_BODY);
      const { camp } = await mkCampaign(u.id, 'Acme Marketing Automation');
      await mkCampaign(u.id, 'Garden Hose Splitters');
      const o = await mkOpp(u.id, site.id, a.id);
      const report = await runAutopilot(u.id, site.id, { trigger: 'manual' });
      const exec = report.executed.find((e) => e.opportunityId === o.id);
      expect(exec?.status).toBe('success');
      const content = (await prisma.article.findUnique({ where: { id: a.id } }))?.content ?? '';
      expect(content).toContain('Acme Marketing Automation');
      expect(content).toContain('Disclosure');
      expect(content.length).toBeGreaterThan(CLEAN_BODY.length);
      expect(await prisma.articleVersion.count({ where: { articleId: a.id } })).toBeGreaterThanOrEqual(1);
      const outcome = report.outcomes.find((x) => x.decision.opportunityId === o.id)!;
      expect(outcome.verification.length).toBeGreaterThan(0);
      expect(outcome.version).not.toBeNull();
      expect(typeof outcome.measureAfter === 'string').toBe(true);
      expect(outcome.decision.context['campaignId']).toBe(camp.id);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 120_000);

  it('L2 without a grant queues the same action for approval (no mutation)', async () => {
    const { u, site } = await setupUser('matchl2', 'autopilot');
    try {
      const a = await mkArticle(u.id, site.id, 'mon-matchl2', CLEAN_BODY);
      await mkCampaign(u.id, 'Acme Marketing Automation');
      const o = await mkOpp(u.id, site.id, a.id);
      const report = await runAutopilot(u.id, site.id, { trigger: 'manual' });
      expect(report.executed).toHaveLength(0);
      expect(report.queued).toHaveLength(1);
      expect(report.queued[0].opportunityId).toBe(o.id);
      expect((await prisma.article.findUnique({ where: { id: a.id } }))?.content).toBe(CLEAN_BODY);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 120_000);
});

describe('monetization safety refusals', () => {
  it('country mismatch never matches — opportunity skipped, nothing written', async () => {
    const { u, site } = await setupUser('ctry', 'autopilot', { growth: true, autoActions: ['apply-product-box'] });
    try {
      const a = await mkArticle(u.id, site.id, 'mon-ctry', CLEAN_BODY);
      await mkCampaign(u.id, 'Acme Marketing Automation', 'DE');
      const o = await mkOpp(u.id, site.id, a.id);
      const report = await runAutopilot(u.id, site.id, { trigger: 'manual' });
      expect(report.executed).toHaveLength(0);
      expect(report.queued).toHaveLength(0);
      const d = report.decisions.find((x) => x.opportunityId === o.id)!;
      expect(d.verdict).toBe('skip');
      expect(d.blockReason).toBe('INSUFFICIENT_EVIDENCE');
      expect((await prisma.article.findUnique({ where: { id: a.id } }))?.content).toBe(CLEAN_BODY);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 120_000);

  it('crowded pages force human approval even with a grant', async () => {
    const { u, site } = await setupUser('dense', 'autopilot', { growth: true, autoActions: ['apply-product-box'] });
    try {
      const { link } = await mkCampaign(u.id, 'Acme Marketing Automation');
      const hop = trackedUrlFor(link.id);
      const stuffed = [
        '# Acme Marketing Automation Compared',
        '',
        `Acme marketing automation overview [offer](${hop}) in the opening paragraph here.`,
        '',
        `Deeper look at acme marketing automation features [offer](${hop}) in paragraph two.`,
        '',
        `Pricing discussion for acme marketing automation buyers [offer](${hop}) continues here.`,
        '',
        `Final verdict on acme marketing automation stacks [offer](${hop}) closes the piece.`,
      ].join('\n');
      const a = await mkArticle(u.id, site.id, 'mon-dense', stuffed);
      const o = await mkOpp(u.id, site.id, a.id);
      const report = await runAutopilot(u.id, site.id, { trigger: 'manual' });
      expect(report.executed).toHaveLength(0);
      const d = report.decisions.find((x) => x.opportunityId === o.id)!;
      expect(d.verdict).toBe('approval');
      expect(d.forcedApprovalNote).toMatch(/density/i);
      expect((await prisma.article.findUnique({ where: { id: a.id } }))?.content).toBe(stuffed);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 120_000);

  it('duplicate placement is refused without touching content', async () => {
    const { u, site } = await setupUser('dupe', 'autopilot', { growth: true, autoActions: ['apply-product-box'] });
    try {
      const { link } = await mkCampaign(u.id, 'Acme Marketing Automation');
      const hop = trackedUrlFor(link.id);
      const pre = `${CLEAN_BODY}\n\n[Acme Marketing Automation](${hop})`;
      const a = await mkArticle(u.id, site.id, 'mon-dupe', pre);
      const o = await mkOpp(u.id, site.id, a.id);
      const report = await runAutopilot(u.id, site.id, { trigger: 'manual' });
      const exec = report.executed.find((e) => e.opportunityId === o.id);
      // Either blocked as duplicate at execute time, or queued — never a second insert.
      const content = (await prisma.article.findUnique({ where: { id: a.id } }))?.content ?? '';
      const occurrences = content.split(hop).length - 1;
      expect(occurrences).toBe(1);
      if (exec) expect(exec.status).not.toBe('success');
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 120_000);

  it('vanished campaign fails closed with no version created', async () => {
    const { u, site } = await setupUser('gone', 'autopilot', { growth: true, autoActions: ['apply-product-box'] });
    try {
      const a = await mkArticle(u.id, site.id, 'mon-gone', CLEAN_BODY);
      const o = await mkOpp(u.id, site.id, a.id);
      const policy = (await resolveSitePolicy(u.id, site.id))!;
      const decision: AutopilotDecision = {
        opportunityId: o.id, opportunityTitle: o.title, category: 'monetization',
        action: 'apply-product-box', risk: 'MEDIUM', verdict: 'auto', blockReason: null,
        evidence: ['test'], expectedObjective: 'test', effort: 'medium', rollback: 'snapshot',
        effectivePriority: 70, priorityBreakdown: [],
        execKey: `auto:v1:${o.id}:apply-product-box:article:${a.id}:deadbeef01`,
        fingerprint: 'deadbeef01',
        context: { articleId: a.id, campaignId: 'missing-campaign-id' },
        deferred: false, forcedApprovalNote: null,
      };
      const out = await executeDecision(u.id, policy, decision, {
        actionsLeft: 5, contentModsLeft: 5, aiCallsLeft: 5, externalCallsLeft: 5,
      });
      expect(out.status).toBe('failed');
      expect((await prisma.article.findUnique({ where: { id: a.id } }))?.content).toBe(CLEAN_BODY);
      expect(await prisma.articleVersion.count({ where: { articleId: a.id } })).toBe(0);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});
