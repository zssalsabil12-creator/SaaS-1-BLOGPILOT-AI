import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { createSessionToken } from '@/lib/auth';
import { GET as commandGet } from '@/app/api/growth/command/route';
import { GET as activationGet } from '@/app/api/growth/activation/route';
import { GET as searchGet } from '@/app/api/search/route';
import { POST as eventPost } from '@/app/api/free-tools/event/route';

process.env['AUTH_SECRET'] ??= 'test-only-auth-secret-for-vitest-phase10';

async function setupUser(tag: string) {
  const u = await prisma.user.create({ data: { email: `p10-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@t.dev`, passwordHash: 'x' } });
  return { u, token: createSessionToken({ userId: u.id }) };
}

const authed = (token: string, url: string) =>
  new Request(url, { headers: { authorization: `Bearer ${token}` } });

describe('command center dataset', () => {
  it('returns trust-labeled metrics, a 3-item plan, and freshness', async () => {
    const { u, token } = await setupUser('cmd');
    try {
      const site = await prisma.connectedSite.create({
        data: { userId: u.id, name: 'S', url: 'https://example.com', platform: 'WP' },
      });
      const a = await prisma.article.create({
        data: {
          userId: u.id, siteId: site.id, title: 'Acme Guide', slug: 'acme-guide',
          content: '# Acme Guide\n\nBody text here.', status: 'PUBLISHED',
        },
      });
      const mk = (category: string, score: number) => prisma.growthOpportunity.create({
        data: {
          userId: u.id, siteId: site.id, key: `p10cmd:${category}:${Date.now()}:${Math.random()}`,
          category, actionType: 'optimize', title: `${category} opp`, description: 'D',
          priorityScore: score, impact: 50, confidence: 'high', effort: 'low',
          status: 'NEW', targetKind: 'article', targetId: a.id, payload: { articleId: a.id },
        },
      });
      await mk('seo', 80);
      await mk('monetization', 70);
      await mk('recovery', 60);
      await mk('seo', 40);
      await prisma.revenueEvent.create({
        data: {
          userId: u.id, articleId: a.id, occurredAt: new Date(), currency: 'USD',
          amountCents: 1200, source: 'csv-import', externalId: `p10-${Date.now()}`,
        },
      });

      const res = await commandGet(authed(token, 'http://localhost/api/growth/command'));
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.ok).toBe(true);
      const { metrics, plan, freshness } = json.data;
      // Every metric carries a trust label; nothing is fabricated.
      for (const m of [metrics.clicks28d, metrics.keywords, metrics.affiliateClicks30d, metrics.openOpportunities]) {
        expect(typeof m.trust === 'string' && m.trust.length > 0).toBe(true);
      }
      expect(metrics.verifiedRevenue30d).toMatchObject({ cents: 1200, currency: 'USD', trust: 'Verified' });
      expect(metrics.aiReadiness.trust).toMatch(/readiness signal/i);
      expect(metrics.openOpportunities.value).toBe(4);
      // Plan: 3 items, distinct categories first, deterministic order.
      expect(plan).toHaveLength(3);
      const cats = plan.map((p: { category: string }) => p.category);
      expect(new Set(cats).size).toBe(3);
      expect(plan[0].priorityScore).toBeGreaterThanOrEqual(plan[1].priorityScore);
      expect(freshness.siteCount).toBe(1);
      expect(freshness.hasGsc).toBe(false);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);

  it('requires auth and labels empty states honestly', async () => {
    const anon = await commandGet(new Request('http://localhost/api/growth/command'));
    expect(anon.status).toBe(401);
    const { u, token } = await setupUser('cmdempty');
    try {
      const res = await commandGet(authed(token, 'http://localhost/api/growth/command'));
      const json = await res.json();
      expect(json.data.metrics.clicks28d).toMatchObject({ value: null, trust: 'No data' });
      expect(json.data.metrics.aiReadiness.value).toBeNull();
      expect(json.data.plan).toHaveLength(0);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});

describe('activation funnel (derived, no new tables)', () => {
  it('walks signup → site → opportunity → action → publish → click → revenue', async () => {
    const { u, token } = await setupUser('act');
    try {
      const base = await activationGet(authed(token, 'http://localhost/api/growth/activation'));
      const fresh = await base.json();
      expect(fresh.data.doneCount).toBe(1); // signup only
      expect(fresh.data.next.id).toBe('site');

      const site = await prisma.connectedSite.create({
        data: { userId: u.id, name: 'S', url: 'https://example.com', platform: 'WP', gscProperty: 'sc-https://example.com/' },
      });
      await prisma.gscSnapshot.create({
        data: {
          userId: u.id, siteId: site.id, dimension: 'page', key: 'https://example.com/a-act',
          date: new Date(), clicks: 10, impressions: 100, ctr: 0.1, position: 5, windowDays: 1,
        },
      });
      const a = await prisma.article.create({
        data: { userId: u.id, siteId: site.id, title: 'A', slug: 'a-act', content: 'x', status: 'PUBLISHED' },
      });
      const opp = await prisma.growthOpportunity.create({
        data: {
          userId: u.id, siteId: site.id, key: `p10act:${Date.now()}`, category: 'seo',
          actionType: 'optimize', title: 'T', description: 'D', priorityScore: 50,
          impact: 50, confidence: 'high', effort: 'low', status: 'NEW',
          targetKind: 'article', targetId: a.id, payload: {},
        },
      });
      await prisma.opportunityAction.create({
        data: { opportunityId: opp.id, userId: u.id, action: 'EXECUTE', result: {} as never },
      });
      const camp = await prisma.affiliateCampaign.create({
        data: { userId: u.id, name: 'C', productName: 'P', affiliateUrl: 'https://example.com/p' },
      });
      const link = await prisma.link.create({
        data: { userId: u.id, url: 'https://example.com/p', urlNormalized: 'https://example.com/p', affiliate: true, campaignId: camp.id },
      });
      await prisma.affiliateClick.create({ data: { userId: u.id, linkId: link.id, campaignId: camp.id, articleId: a.id } });
      await prisma.revenueEvent.create({
        data: {
          userId: u.id, campaignId: camp.id, linkId: link.id, articleId: a.id, occurredAt: new Date(),
          currency: 'USD', amountCents: 900, source: 'csv-import', externalId: `p10a-${Date.now()}`,
        },
      });

      const res = await activationGet(authed(token, 'http://localhost/api/growth/activation'));
      const json = await res.json();
      const byId = new Map(json.data.steps.map((s: { id: string; done: boolean }) => [s.id, s.done]));
      for (const id of ['signup', 'site', 'opportunity', 'action', 'article', 'publish', 'click', 'revenue']) {
        expect(byId.get(id)).toBe(true);
      }
      expect(json.data.next).toBeNull();
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});

describe('global search', () => {
  it('searches only the caller\u2019s workspace with bounds', async () => {
    const mine = await setupUser('searchmine');
    const theirs = await setupUser('searchtheirs');
    try {
      await prisma.article.create({
        data: { userId: mine.u.id, title: 'Acme CRM Pricing Deep Dive', slug: 'acme-crm', content: 'x', status: 'DRAFT', targetKeyword: 'acme crm pricing' },
      });
      await prisma.article.create({
        data: { userId: theirs.u.id, title: 'Acme CRM Pricing Deep Dive', slug: 'acme-crm-t', content: 'x', status: 'DRAFT', targetKeyword: 'acme crm pricing' },
      });
      await prisma.competitor.create({ data: { userId: mine.u.id, domain: 'acme-rival.com' } });

      const res = await searchGet(authed(mine.token, 'http://localhost/api/search?q=acme'));
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.data.articles).toHaveLength(1);
      expect(json.data.keywords).toContain('acme crm pricing');
      expect(json.data.competitors.map((c: { domain: string }) => c.domain)).toContain('acme-rival.com');
      // No leakage of the other tenant's rows.
      expect(JSON.stringify(json.data)).not.toContain('acme-crm-t');

      const short = await searchGet(authed(mine.token, 'http://localhost/api/search?q=x'));
      expect(short.status).toBe(400);
      const anon = await searchGet(new Request('http://localhost/api/search?q=acme'));
      expect(anon.status).toBe(401);
    } finally {
      await prisma.user.delete({ where: { id: mine.u.id } }).catch(() => {});
      await prisma.user.delete({ where: { id: theirs.u.id } }).catch(() => {});
    }
  }, 60_000);
});

describe('tool funnel events', () => {
  it('records known tools/events and rejects everything else', async () => {
    const post = (body: unknown) => eventPost(new Request('http://localhost/api/free-tools/event', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    }));
    const ref = `test-ref-${Date.now()}`;
    const ok = await post({ tool: 'seo-page-audit', event: 'tool_view', ref });
    expect(ok.status).toBe(200);
    expect((await ok.json()).data.recorded).toBe(true);

    const badTool = await post({ tool: 'nuke-everything', event: 'tool_view' });
    expect(badTool.status).toBe(400);
    const badEvent = await post({ tool: 'seo-page-audit', event: 'hacked' });
    expect(badEvent.status).toBe(400);

    const rows = await prisma.toolEvent.findMany({ where: { ref } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ tool: 'seo-page-audit', event: 'tool_view' });
    await prisma.toolEvent.deleteMany({ where: { ref } });
  }, 60_000);
});
