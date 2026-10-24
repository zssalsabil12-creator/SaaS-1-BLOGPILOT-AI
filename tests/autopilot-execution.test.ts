import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { runAutopilot } from '@/lib/autopilot/run';
import { executeDecision } from '@/lib/autopilot/execute';
import { acquireRunLock, releaseRunLock } from '@/lib/autopilot/lock';
import { resolveSitePolicy } from '@/lib/autopilot/policy';
import { restoreVersion } from '@/lib/content-versions';
import type { AutopilotDecision } from '@/lib/autopilot/decide';

// Phase 9 §50–51: execution, idempotency, budgets, breaker, versioning.

async function setupUser(tag: string, automationLevel: string, perms: unknown = {}) {
  const u = await prisma.user.create({ data: { email: `p9-exe-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@t.dev`, passwordHash: 'x' } });
  const site = await prisma.connectedSite.create({
    data: {
      userId: u.id, name: 'S', url: 'https://example.com', platform: 'WP',
      automationLevel, agentPermissions: perms as never,
    },
  });
  return { u, site };
}

let keySeq = 1000;
async function mkOpp(userId: string, siteId: string, fields: Record<string, unknown>) {
  return prisma.growthOpportunity.create({
    data: {
      userId, siteId,
      key: `p9exe:${Date.now()}:${keySeq++}`,
      category: 'technical', actionType: 'optimize', title: 'T', description: 'D',
      priorityScore: 60, impact: 50, confidence: 'high', effort: 'low', status: 'NEW', payload: {},
      ...(fields as Record<string, never>),
    } as never,
  });
}

const FAQABLE = [
  '# CRM Guide',
  '',
  '## Overview',
  '',
  'Customer relationship management helps teams track every conversation across the entire pipeline in one place.',
  '',
  '## What is CRM pricing?',
  '',
  'CRM pricing is the per-seat monthly fee vendors charge for contact management, pipelines, and automation features.',
].join('\n');

describe('dry-run performs zero mutations', () => {
  it('writes no rows, claims nothing, calls nothing', async () => {
    const { u, site } = await setupUser('dry', 'autopilot', { growth: true });
    try {
      const a = await prisma.article.create({
        data: { userId: u.id, siteId: site.id, title: 'No meta', slug: 'dry-meta', content: 'body text here', status: 'PUBLISHED' },
      });
      const o = await mkOpp(u.id, site.id, { targetKind: 'article', targetId: a.id, payload: { articleId: a.id } });
      const report = await runAutopilot(u.id, site.id, { dryRun: true });
      expect(report.dryRun).toBe(true);
      expect(report.evaluated).toBe(1);
      expect(report.decisions[0].verdict).toBe('auto');
      expect(await prisma.agentActivity.count({ where: { userId: u.id } })).toBe(0);
      expect(await prisma.opportunityAction.count({ where: { userId: u.id } })).toBe(0);
      expect(await prisma.articleVersion.count({ where: { articleId: a.id } })).toBe(0);
      // Claims are not tenant-scoped — restrict to this test's opportunity.
      expect(await prisma.processedEvent.count({ where: { eventId: { startsWith: `auto:v1:${o.id}:` } } })).toBe(0);
      expect((await prisma.article.findUnique({ where: { id: a.id } }))?.excerpt).toBeNull();
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});

describe('L2 run executes LOW actions with versioning + verification', () => {
  it('applies metadata and FAQ blocks, versions first, verifies after', async () => {
    const { u, site } = await setupUser('l2run', 'autopilot');
    try {
      const meta = await prisma.article.create({
        data: { userId: u.id, siteId: site.id, title: 'Meta less', slug: 'exe-meta', content: 'Some solid body text about customer management systems.', status: 'PUBLISHED' },
      });
      const faq = await prisma.article.create({
        data: { userId: u.id, siteId: site.id, title: 'FAQ less', slug: 'exe-faq', content: FAQABLE, status: 'PUBLISHED' },
      });
      const o1 = await mkOpp(u.id, site.id, {
        category: 'technical', actionType: 'optimize', priorityScore: 70,
        targetKind: 'article', targetId: meta.id, payload: { articleId: meta.id },
      });
      const o2 = await mkOpp(u.id, site.id, {
        category: 'ai-visibility', actionType: 'optimize', priorityScore: 60,
        targetKind: 'article', targetId: faq.id, payload: { articleId: faq.id, gapType: 'STRUCTURE_GAP' },
      });
      const report = await runAutopilot(u.id, site.id, { trigger: 'manual' });
      expect(report.locked).toBe(false);
      const byOpp = new Map(report.executed.map((e) => [e.opportunityId, e]));
      expect(byOpp.get(o1.id)?.status).toBe('success');
      expect(byOpp.get(o2.id)?.status).toBe('success');

      // Metadata applied + versioned.
      const metaAfter = await prisma.article.findUnique({ where: { id: meta.id } });
      expect(metaAfter?.excerpt).not.toBeNull();
      const metaVersions = await prisma.articleVersion.findMany({ where: { articleId: meta.id } });
      expect(metaVersions.length).toBeGreaterThanOrEqual(1);

      // FAQ block inserted + versioned + rollback works.
      const faqAfter = (await prisma.article.findUnique({ where: { id: faq.id } }))?.content ?? '';
      expect(faqAfter).toContain('Frequently asked questions');
      const faqVersions = await prisma.articleVersion.findMany({
        where: { articleId: faq.id }, orderBy: { version: 'desc' },
      });
      expect(faqVersions.length).toBeGreaterThanOrEqual(1);
      await restoreVersion(u.id, faq.id, faqVersions[faqVersions.length - 1].id);
      expect((await prisma.article.findUnique({ where: { id: faq.id } }))?.content).toBe(FAQABLE);

      // Opportunities progressed to COMPLETED on verified success.
      for (const oid of [o1.id, o2.id]) {
        expect((await prisma.growthOpportunity.findUnique({ where: { id: oid } }))?.status).toBe('COMPLETED');
      }
      // EXECUTE audit rows carry the autopilot attribution + baseline + window.
      // (Layered audit: the underlying writers keep their own EXECUTE rows;
      // autopilot-attributed rows are the ones carrying execKey/measureAfter.)
      const logged = await prisma.opportunityAction.findMany({ where: { userId: u.id, action: 'EXECUTE' } });
      const attributed = logged.filter((row) => typeof (row.result as Record<string, unknown>)['autopilotAction'] === 'string');
      expect(attributed).toHaveLength(2);
      for (const row of attributed) {
        const res = row.result as Record<string, unknown>;
        expect(typeof res['execKey'] === 'string' && (res['execKey'] as string).startsWith('auto:v1:')).toBe(true);
        expect(typeof res['measureAfter'] === 'string').toBe(true);
      }
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 120_000);

  it('is idempotent: a second run will not re-execute the same evidence', async () => {
    const { u, site } = await setupUser('idem', 'autopilot');
    try {
      // Read-only analyze succeeds but intentionally leaves the opportunity
      // open — the exact-evidence claim is what prevents re-execution.
      const o = await mkOpp(u.id, site.id, {
        category: 'competitor', actionType: 'counterattack', priorityScore: 60,
        targetKind: 'keyword', targetId: null,
        payload: { competitorCapturedAt: new Date().toISOString().slice(0, 10) },
      });
      const first = await runAutopilot(u.id, site.id, { trigger: 'manual' });
      expect(first.executed.find((e) => e.opportunityId === o.id)?.status).toBe('success');
      expect((await prisma.growthOpportunity.findUnique({ where: { id: o.id } }))?.status).toBe('NEW');
      const second = await runAutopilot(u.id, site.id, { trigger: 'manual' });
      // Same evidence → DUPLICATE skip (no second execution of any kind).
      expect(second.executed.find((e) => e.opportunityId === o.id)).toBeUndefined();
      expect(second.decisions.find((d) => d.opportunityId === o.id)?.blockReason).toBe('DUPLICATE');
      const claims = await prisma.processedEvent.count({ where: { eventId: { startsWith: `auto:v1:${o.id}:` } } });
      expect(claims).toBe(1);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 120_000);
});

describe('L1 run queues approvals without mutating', () => {
  it('creates pending_approval rows with previews and leaves content alone', async () => {
    const { u, site } = await setupUser('l1run', 'review');
    try {
      const a = await prisma.article.create({
        data: { userId: u.id, siteId: site.id, title: 'Meta less', slug: 'l1-meta', content: 'Body text here for the test.', status: 'PUBLISHED' },
      });
      const o = await mkOpp(u.id, site.id, { targetKind: 'article', targetId: a.id, payload: { articleId: a.id } });
      const report = await runAutopilot(u.id, site.id, { trigger: 'manual' });
      expect(report.executed).toHaveLength(0);
      expect(report.queued).toHaveLength(1);
      expect(report.queued[0].opportunityId).toBe(o.id);
      const pending = await prisma.agentActivity.findFirst({
        where: { userId: u.id, status: 'pending_approval' },
      });
      expect(pending).not.toBeNull();
      const payload = pending!.payload as Record<string, unknown>;
      expect(payload['kind']).toBe('autopilot');
      expect(payload['autopilotAction']).toBe('apply-metadata');
      expect(payload['execKey']).toBe(report.queued[0] && report.decisions.find((d) => d.opportunityId === o.id)?.execKey);
      expect(typeof payload['rollback'] === 'string' && (payload['rollback'] as string).length > 10).toBe(true);
      // Nothing mutated.
      expect((await prisma.article.findUnique({ where: { id: a.id } }))?.excerpt).toBeNull();
      expect(await prisma.articleVersion.count({ where: { articleId: a.id } })).toBe(0);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});

describe('proposal-only and HIGH actions never auto-mutate', () => {
  function crafted(userId: string, action: AutopilotDecision['action']): AutopilotDecision {
    return {
      opportunityId: 'x', opportunityTitle: 'x', category: 'seo', action,
      risk: action === 'publish' || action === 'delete-content' ? 'HIGH' : 'MEDIUM',
      verdict: 'auto', blockReason: null, evidence: ['test'], expectedObjective: 'test',
      effort: 'low', rollback: 'manual', effectivePriority: 50, priorityBreakdown: [],
      execKey: `auto:v1:test:${action}:article:x:fp`, fingerprint: 'fp',
      context: { articleId: 'x' }, deferred: false, forcedApprovalNote: null,
    };
  }
  it('executeDecision refuses proposal/HIGH kinds', async () => {
    const { u, site } = await setupUser('prop', 'autopilot', { growth: true, autoActions: ['refresh-article'] });
    try {
      const policy = (await resolveSitePolicy(u.id, site.id))!;
      const budgets = { actionsLeft: 10, contentModsLeft: 10, aiCallsLeft: 10, externalCallsLeft: 10 };
      for (const kind of ['refresh-article', 'republish', 'publish', 'delete-content'] as const) {
        const out = await executeDecision(u.id, policy, crafted(u.id, kind), { ...budgets });
        expect(out.status).toBe('blocked');
        expect(out.blockReason).toBe('MANUAL_ONLY');
      }
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);

  it('a full L3 run still routes drafts to approval, never auto-publishing', async () => {
    const { u, site } = await setupUser('pub', 'autopilot', { growth: true });
    try {
      const d = await prisma.article.create({
        data: { userId: u.id, siteId: site.id, title: 'Ship me', slug: 'ship-me', content: 'Finished draft body text here.', status: 'DRAFT' },
      });
      await mkOpp(u.id, site.id, {
        category: 'content', actionType: 'publish', targetKind: 'article', targetId: d.id,
        payload: { articleId: d.id },
      });
      const report = await runAutopilot(u.id, site.id, { trigger: 'manual' });
      expect(report.executed).toHaveLength(0);
      expect(report.queued).toHaveLength(1);
      expect(report.queued[0].action).toBe('publish');
      expect((await prisma.article.findUnique({ where: { id: d.id } }))?.status).toBe('DRAFT');
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});

describe('budgets, locks, circuit breaker, isolation', () => {
  it('respects maxActionsPerRun and defers the rest', async () => {
    const { u, site } = await setupUser('bud', 'autopilot', { maxActionsPerRun: 1 });
    try {
      for (const slug of ['bud-1', 'bud-2', 'bud-3']) {
        const a = await prisma.article.create({
          data: { userId: u.id, siteId: site.id, title: slug, slug, content: 'Body text for budget test.', status: 'PUBLISHED' },
        });
        await mkOpp(u.id, site.id, { targetKind: 'article', targetId: a.id, payload: { articleId: a.id } });
      }
      const report = await runAutopilot(u.id, site.id, { trigger: 'manual' });
      expect(report.executed).toHaveLength(1);
      expect(report.deferred.length).toBeGreaterThanOrEqual(2);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 120_000);

  it('holds one run per site and reclaims stale locks', async () => {
    const first = await acquireRunLock('lock-test-site');
    expect(first.acquired).toBe(true);
    const second = await acquireRunLock('lock-test-site');
    expect(second.acquired).toBe(false);
    await releaseRunLock('lock-test-site');
    const third = await acquireRunLock('lock-test-site');
    expect(third.acquired).toBe(true);
    await releaseRunLock('lock-test-site');

    // Stale claim (31 min old) is reclaimed.
    await prisma.processedEvent.create({
      data: {
        eventId: 'autopilot-run:stale-site', eventType: 'autopilot-run',
        createdAt: new Date(Date.now() - 31 * 60_000),
      },
    });
    try {
      const r = await acquireRunLock('stale-site');
      expect(r.acquired).toBe(true);
      expect(r.reclaimedStale).toBe(true);
    } finally {
      await releaseRunLock('stale-site');
    }
  }, 60_000);

  it('two concurrent acquirers arbitrate to exactly one winner', async () => {
    const key = `race-site-${Date.now()}`;
    const [a, b] = await Promise.all([acquireRunLock(key), acquireRunLock(key)]);
    try {
      expect([a.acquired, b.acquired].filter(Boolean)).toHaveLength(1);
    } finally {
      await releaseRunLock(key);
    }
  }, 60_000);

  it('opens the circuit after 3 consecutive failures and pauses the site', async () => {
    const { u, site } = await setupUser('circ', 'autopilot');
    try {
      // Seed 3 consecutive autopilot failures for this site.
      for (let i = 0; i < 3; i++) {
        await prisma.agentActivity.create({
          data: {
            userId: u.id, siteId: site.id, executionId: `seed-fail-${i}-${Date.now()}`, agent: 'system',
            action: 'autopilot-exec:apply-metadata', status: 'failed', error: 'seeded',
          },
        });
      }
      const a = await prisma.article.create({
        data: { userId: u.id, siteId: site.id, title: 'Meta less', slug: 'circ-meta', content: 'Body text.', status: 'PUBLISHED' },
      });
      await mkOpp(u.id, site.id, { targetKind: 'article', targetId: a.id, payload: { articleId: a.id } });
      const report = await runAutopilot(u.id, site.id, { trigger: 'manual' });
      expect(report.circuitOpen).toBe(true);
      expect(report.executed).toHaveLength(0);
      const d = report.decisions.find((x) => x.action === 'apply-metadata');
      expect(d?.blockReason).toBe('CIRCUIT_OPEN');
      expect((await prisma.article.findUnique({ where: { id: a.id } }))?.excerpt).toBeNull();
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);

  it('isolates failures: one bad action does not abort the rest', async () => {
    const { u, site } = await setupUser('iso', 'autopilot');
    try {
      const good = await prisma.article.create({
        data: { userId: u.id, siteId: site.id, title: 'Good', slug: 'iso-good', content: 'Body text for isolation test.', status: 'PUBLISHED' },
      });
      // Opportunity pointing at a missing article → execute-time block.
      const badOpp = await mkOpp(u.id, site.id, {
        category: 'technical', actionType: 'optimize', priorityScore: 90,
        targetKind: 'article', targetId: 'missing-article-id', payload: { articleId: 'missing-article-id' },
      });
      const goodOpp = await mkOpp(u.id, site.id, {
        category: 'technical', actionType: 'optimize', priorityScore: 10,
        targetKind: 'article', targetId: good.id, payload: { articleId: good.id },
      });
      void badOpp;
      const report = await runAutopilot(u.id, site.id, { trigger: 'manual' });
      // Missing article → mapping has no article → falls to unsupported/analyze path;
      // the good one must still succeed regardless.
      expect(report.executed.find((e) => e.opportunityId === goodOpp.id)?.status).toBe('success');
      expect((await prisma.article.findUnique({ where: { id: good.id } }))?.excerpt).not.toBeNull();
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 120_000);
});
