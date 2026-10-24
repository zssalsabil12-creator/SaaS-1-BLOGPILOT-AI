import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { createSessionToken } from '@/lib/auth';
import { POST as wsPost } from '@/app/api/agency/workspaces/route';
import { POST as clientPost } from '@/app/api/agency/clients/route';
import { GET as reportGet } from '@/app/api/agency/reports/client/route';
import { GET as pruneGet } from '@/app/api/maintenance/prune/route';
import { buildClientReport } from '@/lib/agency/report';

// Phase 11 §22–26, §28–29, §53: deterministic client-safe reports + pruning.

process.env['AUTH_SECRET'] ??= 'test-only-auth-secret-for-vitest-phase11';
process.env['CRON_SECRET'] ??= 'test-cron-secret-0123456789abcdef-min-length';

async function setupUser(tag: string, plan = 'agency') {
  const u = await prisma.user.create({ data: { email: `p11r-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@t.dev`, passwordHash: 'x' } });
  await prisma.subscription.create({ data: { userId: u.id, plan, status: 'active' } });
  return { u, token: createSessionToken({ userId: u.id }) };
}

const authed = (token: string, url: string) =>
  new Request(url, { headers: { authorization: `Bearer ${token}` } });

async function setupAgency(tag: string) {
  const { u, token } = await setupUser(tag, 'agency');
  const post = (body: unknown) => new Request('http://localhost/test', {
    method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const wsRes = await wsPost(post({ name: 'Agency', brandName: 'Acme SEO' }));
  const wsId = ((await wsRes.json()).data.workspace.id) as string;
  const clRes = await clientPost(post({ workspaceId: wsId, name: 'Client A' }));
  const clientId = ((await clRes.json()).data.client.id) as string;
  const site = await prisma.connectedSite.create({
    data: { userId: u.id, name: 'Client site', url: 'https://client.example.com', platform: 'WordPress', workspaceId: wsId, clientId },
  });
  return { u, token, wsId, clientId, site };
}

describe('client reports', () => {
  it('builds deterministic, trust-labeled, client-safe output', async () => {
    const ctx = await setupAgency('rep');
    try {
      await prisma.article.create({
        data: {
          userId: ctx.u.id, siteId: ctx.site.id, title: 'Client post', slug: `cp-${Date.now()}`,
          content: '# Client post\n\nBody text here.', status: 'PUBLISHED',
        },
      });
      await prisma.growthOpportunity.create({
        data: {
          userId: ctx.u.id, siteId: ctx.site.id, key: `p11rep:${Date.now()}`,
          category: 'seo', actionType: 'optimize', title: 'Weak SEO score', description: 'Fix headings.',
          priorityScore: 70, impact: 60, confidence: 'high', effort: 'medium',
          status: 'NEW', targetKind: 'article', targetId: ctx.site.id, payload: {},
        },
      });
      const url = `http://localhost/test?workspaceId=${ctx.wsId}&clientId=${ctx.clientId}&windowDays=28`;
      const first = await reportGet(authed(ctx.token, url));
      expect(first.status).toBe(200);
      const r1 = (await first.json()).data.report;
      // Determinism: same inputs twice → same metrics.
      const second = await reportGet(authed(ctx.token, url));
      const r2 = (await second.json()).data.report;
      expect(JSON.stringify(r1.sections)).toBe(JSON.stringify(r2.sections));
      expect(JSON.stringify(r1.executiveSummary)).toBe(JSON.stringify(r2.executiveSummary));
      // Brand identity + scope, no secrets anywhere.
      expect(r1.scope.brandName).toBe('Acme SEO');
      expect(r1.scope.clientName).toBe('Client A');
      expect(r1.scope.sites).toHaveLength(1);
      const dump = JSON.stringify(r1);
      expect(dump).not.toMatch(/apiKey|password|secret|token/i);
      // Trust labels travel with every section.
      for (const s of r1.sections) {
        expect(typeof s.trust === 'string' && s.trust.length > 0).toBe(true);
      }
      const rev = r1.sections.find((s: { title: string }) => s.title === 'Verified revenue');
      expect(rev.trust).toMatch(/verified/i);
      const ai = r1.sections.find((s: { title: string }) => s.title === 'AI visibility readiness');
      expect(ai.trust).toMatch(/readiness signal/i);
      expect(r1.nextActions.length).toBeGreaterThan(0);
    } finally {
      await prisma.user.delete({ where: { id: ctx.u.id } }).catch(() => {});
    }
  }, 120_000);

  it('enforces plan gates, tenant isolation, and multi-currency honesty', async () => {
    const ctx = await setupAgency('rep2');
    const free = await setupUser('repfree', 'free');
    const stranger = await setupUser('repstranger', 'agency');
    try {
      // Free plan cannot generate reports.
      const denied = await reportGet(authed(free.token, `http://localhost/test?workspaceId=${ctx.wsId}`));
      expect(denied.status).toBe(402);
      // Stranger cannot read another workspace.
      const foreign = await reportGet(authed(stranger.token, `http://localhost/test?workspaceId=${ctx.wsId}`));
      expect(foreign.status).toBe(403);
      // Unknown client fails closed.
      const bad = await reportGet(authed(ctx.token, `http://localhost/test?workspaceId=${ctx.wsId}&clientId=nope`));
      expect(bad.status).toBe(404);
      // Multi-currency revenue stays separated.
      await prisma.revenueEvent.createMany({
        data: [
          { userId: ctx.u.id, occurredAt: new Date(), currency: 'USD', amountCents: 1000, source: 'csv-import', externalId: `mc1-${Date.now()}` },
          { userId: ctx.u.id, occurredAt: new Date(), currency: 'EUR', amountCents: 200, source: 'csv-import', externalId: `mc2-${Date.now()}` },
        ],
      });
      const res = await reportGet(authed(ctx.token, `http://localhost/test?workspaceId=${ctx.wsId}&clientId=${ctx.clientId}`));
      const report = (await res.json()).data.report;
      const revLines = report.sections.find((s: { title: string }) => s.title === 'Verified revenue').lines.join(' ');
      expect(revLines).toMatch(/USD/);
      expect(revLines).toMatch(/EUR/);
      expect(revLines).not.toMatch(/total|combined/i);
      // Pure builder determinism without HTTP.
      const direct = await buildClientReport({
        ownerId: ctx.u.id, workspaceName: 'W', brandName: null, clientName: null,
        siteIds: [ctx.site.id], windowDays: 28,
      });
      expect(direct.windowDays).toBe(28);
      expect(direct.scope.sites).toHaveLength(1);
    } finally {
      for (const s of [ctx, free, stranger]) {
        await prisma.user.delete({ where: { id: s.u.id } }).catch(() => {});
      }
    }
  }, 120_000);
});

describe('retention maintenance', () => {
  it('prunes old tool events only, gated by cron secret', async () => {
    const SECRET = 'test-cron-secret-0123456789abcdef-min-length';
    const prev = process.env['CRON_SECRET'];
    process.env['CRON_SECRET'] = SECRET;
    const cron = (params = '') => new Request(`http://localhost/api/maintenance/prune${params}`, {
      headers: { authorization: `Bearer ${SECRET}` },
    });
    try {
      const anon = await pruneGet(new Request('http://localhost/api/maintenance/prune'));
      expect(anon.status).toBe(401);
      const old = await prisma.toolEvent.create({
        data: { tool: 'seo-page-audit', event: 'tool_view', createdAt: new Date(Date.now() - 100 * 86_400_000) },
      });
      const fresh = await prisma.toolEvent.create({
        data: { tool: 'seo-page-audit', event: 'tool_view' },
      });
      const { u } = await setupUser('prune', 'free');
      try {
        const rev = await prisma.revenueEvent.create({
          data: {
            userId: u.id, occurredAt: new Date(Date.now() - 200 * 86_400_000), currency: 'USD',
            amountCents: 100, source: 'csv-import', externalId: `old-rev-${Date.now()}`,
          },
        });
        const res = await pruneGet(cron('?days=90'));
        expect(res.status).toBe(200);
        const body = await res.json();
        expect(body.data.pruned.toolEvent).toBeGreaterThanOrEqual(1);
        expect(body.data.preserved).toContain('RevenueEvent');
        expect(await prisma.toolEvent.findUnique({ where: { id: old.id } })).toBeNull();
        expect(await prisma.toolEvent.findUnique({ where: { id: fresh.id } })).not.toBeNull();
        // Financial records are never pruned, however old.
        expect(await prisma.revenueEvent.findUnique({ where: { id: rev.id } })).not.toBeNull();
        await prisma.toolEvent.delete({ where: { id: fresh.id } }).catch(() => {});
      } finally {
        await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
      }
    } finally {
      if (prev === undefined) delete process.env['CRON_SECRET'];
      else process.env['CRON_SECRET'] = prev;
    }
  }, 60_000);
});
