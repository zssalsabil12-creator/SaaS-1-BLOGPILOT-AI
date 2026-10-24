import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { createSessionToken } from '@/lib/auth';
import { executeDecision } from '@/lib/autopilot/execute';
import { resolveSitePolicy } from '@/lib/autopilot/policy';
import { POST as dryRunPost } from '@/app/api/growth/autopilot/dry-run/route';
import { POST as runPost } from '@/app/api/growth/autopilot/run/route';
import { GET as statusGet } from '@/app/api/growth/autopilot/status/route';
import { POST as approvePost } from '@/app/api/activity/[id]/approve/route';
import type { AutopilotDecision } from '@/lib/autopilot/decide';

// Phase 9 §41, §53: server-side authorization. The client sends ids only;
// levels, permissions, and ownership are re-read from the database.
process.env['AUTH_SECRET'] ??= 'test-only-auth-secret-for-vitest-autopilot-security';

async function setupUser(tag: string) {
  const u = await prisma.user.create({ data: { email: `p9-sec-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@t.dev`, passwordHash: 'x' } });
  const site = await prisma.connectedSite.create({
    data: { userId: u.id, name: 'S', url: 'https://example.com', platform: 'WP', automationLevel: 'autopilot', agentPermissions: { growth: true } as never },
  });
  return { u, site, token: createSessionToken({ userId: u.id }) };
}

const req = (token: string | null, body?: unknown) =>
  new Request('http://localhost/test', {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

describe('unauthenticated access', () => {
  it('rejects anonymous calls to autopilot routes', async () => {
    const r1 = await dryRunPost(req(null, { siteId: 'x' }));
    expect(r1.status).toBe(401);
    const r2 = await runPost(req(null, { siteId: 'x' }));
    expect(r2.status).toBe(401);
    const r3 = await statusGet(new Request('http://localhost/test?siteId=x'));
    expect(r3.status).toBe(401);
  });
});

describe('tenant isolation', () => {
  it('cannot run, inspect, or approve another user\u2019s site and queue', async () => {
    const victim = await setupUser('victim');
    const attacker = await setupUser('attacker');
    try {
      const a = await prisma.article.create({
        data: { userId: victim.u.id, siteId: victim.site.id, title: 'V', slug: 'v-sec', content: 'body text here', status: 'PUBLISHED' },
      });
      const opp = await prisma.growthOpportunity.create({
        data: {
          userId: victim.u.id, siteId: victim.site.id, key: `p9sec:${Date.now()}`,
          category: 'technical', actionType: 'optimize', title: 'T', description: 'D',
          priorityScore: 60, impact: 50, confidence: 'high', effort: 'low',
          status: 'NEW', targetKind: 'article', targetId: a.id, payload: { articleId: a.id },
        },
      });
      const pending = await prisma.agentActivity.create({
        data: {
          userId: victim.u.id, siteId: victim.site.id, executionId: `sec-pending-${Date.now()}`,
          agent: 'system', action: 'autopilot-proposal:apply-metadata', status: 'pending_approval',
          payload: {
            kind: 'autopilot', autopilotAction: 'apply-metadata', opportunityId: opp.id,
            execKey: `sec-key-${Date.now()}`, siteId: victim.site.id, risk: 'LOW',
            articleId: a.id, evidence: ['x'], rollback: 'snapshot',
          } as never,
        },
      });
      try {
        // Attacker cannot run the victim's site (unknown to them).
        const run = await runPost(req(attacker.token, { siteId: victim.site.id }));
        expect(run.status).toBe(404);
        // Attacker cannot read the victim's status.
        const st = await statusGet(new Request(`http://localhost/test?siteId=${victim.site.id}`, {
          headers: { authorization: `Bearer ${attacker.token}` },
        }));
        expect(st.status).toBe(404);
        // Attacker cannot approve the victim's queued action (forged execution ID).
        const ap = await approvePost(req(attacker.token, {}), { params: Promise.resolve({ id: pending.id }) });
        expect(ap.status).toBe(404);
        // Nothing changed for the victim.
        expect((await prisma.article.findUnique({ where: { id: a.id } }))?.excerpt).toBeNull();
        expect((await prisma.agentActivity.findUnique({ where: { id: pending.id } }))?.status).toBe('pending_approval');

        // Lib level: foreign opportunity is refused even with a valid policy.
        const attackerPolicy = (await resolveSitePolicy(attacker.u.id, attacker.site.id))!;
        const out = await executeDecision(attacker.u.id, attackerPolicy, {
          opportunityId: opp.id, opportunityTitle: 'x', category: 'technical',
          action: 'apply-metadata', risk: 'LOW', verdict: 'auto', blockReason: null,
          evidence: ['x'], expectedObjective: 'x', effort: 'low', rollback: 'x',
          effectivePriority: 1, priorityBreakdown: [], execKey: `auto:v1:${opp.id}:x`,
          fingerprint: 'x', context: { articleId: a.id }, deferred: false, forcedApprovalNote: null,
        }, { actionsLeft: 5, contentModsLeft: 5, aiCallsLeft: 5, externalCallsLeft: 5 });
        expect(out.status).toBe('blocked');
        expect(out.blockReason).toBe('POLICY_BLOCKED');
      } finally {
        await prisma.agentActivity.delete({ where: { id: pending.id } }).catch(() => {});
      }
    } finally {
      await prisma.user.delete({ where: { id: victim.u.id } }).catch(() => {});
      await prisma.user.delete({ where: { id: attacker.u.id } }).catch(() => {});
    }
  }, 120_000);
});

describe('approval integrity', () => {
  it('approves the owner\u2019s queued metadata action exactly once', async () => {
    const { u, site } = await setupUser('approve');
    try {
      const a = await prisma.article.create({
        data: { userId: u.id, siteId: site.id, title: 'Approve me', slug: 'appr-meta', content: 'Body text for approval test.', status: 'PUBLISHED' },
      });
      const opp = await prisma.growthOpportunity.create({
        data: {
          userId: u.id, siteId: site.id, key: `p9appr:${Date.now()}`,
          category: 'technical', actionType: 'optimize', title: 'T', description: 'D',
          priorityScore: 60, impact: 50, confidence: 'high', effort: 'low',
          status: 'NEW', targetKind: 'article', targetId: a.id, payload: { articleId: a.id },
        },
      });
      const token = createSessionToken({ userId: u.id });
      const pending = await prisma.agentActivity.create({
        data: {
          userId: u.id, siteId: site.id, executionId: `appr-${Date.now()}`, agent: 'system',
          action: 'autopilot-proposal:apply-metadata', status: 'pending_approval',
          payload: {
            kind: 'autopilot', autopilotAction: 'apply-metadata', opportunityId: opp.id,
            execKey: `appr-key-${Date.now()}`, siteId: site.id, risk: 'LOW',
            articleId: a.id, evidence: ['Meta empty'], rollback: 'snapshot',
          } as never,
        },
      });
      const first = await approvePost(req(token, {}), { params: Promise.resolve({ id: pending.id }) });
      expect(first.status).toBe(200);
      expect((await prisma.article.findUnique({ where: { id: a.id } }))?.excerpt).not.toBeNull();
      expect((await prisma.agentActivity.findUnique({ where: { id: pending.id } }))?.status).toBe('success');
      // Second approval finds nothing pending → 404, no double write.
      const versionsAfter = await prisma.articleVersion.count({ where: { articleId: a.id } });
      const second = await approvePost(req(token, {}), { params: Promise.resolve({ id: pending.id }) });
      expect(second.status).toBe(404);
      expect(await prisma.articleVersion.count({ where: { articleId: a.id } })).toBe(versionsAfter);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 120_000);

  it('records HIGH-risk approval without mutating (delete-content)', async () => {
    const { u, site, token } = await setupUser('delappr');
    try {
      const a = await prisma.article.create({
        data: { userId: u.id, siteId: site.id, title: 'Keep me', slug: 'keep-me', content: 'Precious body text.', status: 'PUBLISHED' },
      });
      const pending = await prisma.agentActivity.create({
        data: {
          userId: u.id, siteId: site.id, executionId: `del-${Date.now()}`, agent: 'system',
          action: 'autopilot-proposal:delete-content', status: 'pending_approval',
          payload: {
            kind: 'autopilot', autopilotAction: 'delete-content', opportunityId: 'none',
            execKey: `del-key-${Date.now()}`, siteId: site.id, risk: 'HIGH',
            articleId: a.id, evidence: ['owner requested review'], rollback: 'manual',
            manualNext: 'editor',
          } as never,
        },
      });
      const res = await approvePost(req(token, {}), { params: Promise.resolve({ id: pending.id }) });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.data.approved).toBe(true);
      expect((await prisma.agentActivity.findUnique({ where: { id: pending.id } }))?.status).toBe('approved');
      // Article untouched — approval never deletes.
      expect(await prisma.article.findUnique({ where: { id: a.id } })).not.toBeNull();
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 120_000);

  it('rejects tampered payload kinds', async () => {
    const { u, site, token } = await setupUser('tamper');
    try {
      const pending = await prisma.agentActivity.create({
        data: {
          userId: u.id, siteId: site.id, executionId: `tamper-${Date.now()}`, agent: 'system',
          action: 'something-evil', status: 'pending_approval',
          payload: { kind: 'nuke-everything' } as never,
        },
      });
      const res = await approvePost(req(token, {}), { params: Promise.resolve({ id: pending.id }) });
      expect(res.status).toBe(422);
      expect((await prisma.agentActivity.findUnique({ where: { id: pending.id } }))?.status).toBe('pending_approval');
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});

describe('ungrantable HIGH actions', () => {
  it('publish stays approval-bound even with an explicit grant', async () => {
    const { u, site } = await setupUser('grantpub');
    try {
      await prisma.connectedSite.update({
        where: { id: site.id },
        data: { agentPermissions: { growth: true, autoActions: ['publish', 'delete-content'] } as never },
      });
      const d = await prisma.article.create({
        data: { userId: u.id, siteId: site.id, title: 'Ship', slug: 'ship-grant', content: 'Draft body.', status: 'DRAFT' },
      });
      await prisma.growthOpportunity.create({
        data: {
          userId: u.id, siteId: site.id, key: `p9grant:${Date.now()}`,
          category: 'content', actionType: 'publish', title: 'T', description: 'D',
          priorityScore: 90, impact: 80, confidence: 'high', effort: 'low',
          status: 'NEW', targetKind: 'article', targetId: d.id, payload: { articleId: d.id },
        },
      });
      const { buildRunPlan } = await import('@/lib/autopilot/decide');
      const plan = await buildRunPlan(u.id, (await resolveSitePolicy(u.id, site.id))!);
      const pub = plan.decisions.find((x) => x.action === 'publish')!;
      expect(pub.verdict).toBe('approval');
      expect((await prisma.article.findUnique({ where: { id: d.id } }))?.status).toBe('DRAFT');
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});
