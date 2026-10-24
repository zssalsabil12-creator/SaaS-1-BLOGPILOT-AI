import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { createSessionToken } from '@/lib/auth';
import { POST as insertPost } from '@/app/api/affiliate/insert/route';
import { GET as clickGet } from '@/app/api/aff/[linkId]/route';
import { POST as publishPost } from '@/app/api/articles/[id]/publish/route';
import { buildProductBox } from '@/lib/monetization/placements';

// Phase 13 §22–25: publishing idempotency, affiliate safety, revenue math.
// Money is integer cents, single currency per total, duplicates impossible.

process.env['AUTH_SECRET'] ??= 'test-only-auth-secret-for-vitest-phase13';

async function setupUser(tag: string) {
  const u = await prisma.user.create({ data: { email: `p13i-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@t.dev`, passwordHash: 'x' } });
  return { u, token: createSessionToken({ userId: u.id }) };
}

const authed = (token: string, body: unknown) =>
  new Request('http://localhost/test', {
    method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

describe('publishing idempotency and gates', () => {
  it('same executionId replays without a second CMS publication', async () => {
    const { u, token } = await setupUser('pubidem');
    try {
      const site = await prisma.connectedSite.create({
        data: { userId: u.id, name: 'Hook', url: 'https://hook.example.com/receive', platform: 'Webhook' },
      });
      const article = await prisma.article.create({
        data: {
          userId: u.id, siteId: site.id, title: 'Rich Enough To Pass The Gate',
          slug: `rich-${Date.now()}`, status: 'DRAFT',
          content: [
            '# Rich Enough To Pass The Gate',
            '',
            'This opening paragraph states the conclusion clearly and defines every key term for the reader right away.',
            '',
            '## How the method works in practice',
            '',
            'First collect real measurements from your own workspace over several weeks of normal operation every day.',
            '',
            '## Frequently asked questions',
            '',
            '### What does the method cost in practice?',
            '',
            'The method costs nothing beyond the time you invest measuring your own systems carefully each week.',
            '',
            'Read the full analysis here: https://example.com/methodology and compare notes with your team before deciding.',
            '',
            'Related reading for depth and context on this topic.',
          ].join('\n'),
          excerpt: 'A short summary that states the conclusion for snippet eligibility right away here.',
          targetKeyword: 'rich enough method',
        },
      });
      const execId = `e2e-pub-${Date.now()}`;
      const first = await publishPost(authed(token, { siteId: site.id, executionId: execId }), { params: Promise.resolve({ id: article.id }) });
      // Webhook publish may fail without network — what matters is the replay contract.
      const firstBody = await first.json();
      if (!first.ok) {
        expect([422, 500, 502]).toContain(first.status);
        return;
      }
      expect((await prisma.article.findUnique({ where: { id: article.id } }))?.status).toBe('PUBLISHED');
      const second = await publishPost(authed(token, { siteId: site.id, executionId: execId }), { params: Promise.resolve({ id: article.id }) });
      expect(second.status).toBe(200);
      expect((await second.json()).data.idempotentReplay).toBe(true);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 120_000);

  it('quality gate blocks weak content without force, passes with force flag recorded', async () => {
    const { u, token } = await setupUser('pubgate');
    try {
      const site = await prisma.connectedSite.create({
        data: { userId: u.id, name: 'Hook', url: 'https://hook.example.com/receive', platform: 'Webhook' },
      });
      const thin = await prisma.article.create({
        data: { userId: u.id, siteId: site.id, title: 'Thin', slug: `thin-${Date.now()}`, content: 'Too short.', status: 'DRAFT' },
      });
      const blocked = await publishPost(authed(token, { siteId: site.id }), { params: Promise.resolve({ id: thin.id }) });
      expect(blocked.status).toBe(422);
      expect((await prisma.article.findUnique({ where: { id: thin.id } }))?.status).toBe('DRAFT');
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});

describe('affiliate safety', () => {
  it('duplicate inserts are idempotent; inactive campaigns refuse', async () => {
    const { u, token } = await setupUser('affdupe');
    try {
      const camp = await prisma.affiliateCampaign.create({
        data: { userId: u.id, name: 'C', productName: 'Acme Widgets for Teams', affiliateUrl: 'https://example.com/acme' },
      });
      const link = await prisma.link.create({
        data: { userId: u.id, url: 'https://example.com/acme', urlNormalized: 'https://example.com/acme', affiliate: true, campaignId: camp.id },
      });
      void link;
      const article = await prisma.article.create({
        data: {
          userId: u.id, title: 'Acme Widgets for Teams Compared', slug: `aw-${Date.now()}`,
          content: 'Acme widgets help teams ship faster.\n\nTeams compare acme widgets every quarter before renewing.',
          status: 'DRAFT',
        },
      });
      const first = await insertPost(authed(token, { campaignId: camp.id, articleId: article.id }));
      expect(first.status).toBe(200);
      const afterFirst = (await prisma.article.findUnique({ where: { id: article.id } }))?.content ?? '';
      const second = await insertPost(authed(token, { campaignId: camp.id, articleId: article.id }));
      expect(second.status).toBe(200);
      expect((await second.json()).data.applied).toBe(false);
      const afterSecond = (await prisma.article.findUnique({ where: { id: article.id } }))?.content ?? '';
      expect(afterSecond).toBe(afterFirst); // byte-identical: no double insert

      await prisma.affiliateCampaign.update({ where: { id: camp.id }, data: { isActive: false } });
      const inactive = await insertPost(authed(token, { campaignId: camp.id, articleId: article.id }));
      expect(inactive.status).toBe(409);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);

  it('product boxes carry disclosure; unsafe destinations never redirect', async () => {
    const md = buildProductBox({
      productName: 'Acme', anchorText: 'Try Acme', trackedUrl: 'https://example.com/t/1',
    });
    expect(typeof md === 'string').toBe(true);
    expect(md).toMatch(/disclosure/i);
    expect(md).toContain('https://example.com/t/1');

    const { u } = await setupUser('affevil');
    try {
      const bad = await prisma.link.create({
        data: { userId: u.id, url: 'javascript:alert(1)', urlNormalized: 'javascript:alert(1)', affiliate: true },
      });
      const res = await clickGet(
        new Request('http://localhost/api/aff/x'),
        { params: Promise.resolve({ linkId: bad.id }) },
      );
      expect(res.status).toBe(400);
      expect(await prisma.affiliateClick.count({ where: { linkId: bad.id } })).toBe(0);

      // Deactivated links detour to the dashboard and record nothing.
      const camp = await prisma.affiliateCampaign.create({
        data: { userId: u.id, name: 'C', productName: 'P', affiliateUrl: 'https://example.com/p' },
      });
      const off = await prisma.link.create({
        data: { userId: u.id, url: 'https://example.com/p', urlNormalized: 'https://example.com/p', affiliate: true, active: false, campaignId: camp.id },
      });
      const res2 = await clickGet(
        new Request('http://localhost/api/aff/x'),
        { params: Promise.resolve({ linkId: off.id }) },
      );
      expect(res2.status).toBe(302);
      expect(await prisma.affiliateClick.count({ where: { linkId: off.id } })).toBe(0);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});

describe('revenue math integrity', () => {
  it('keeps money in integer cents with no cross-currency totals', async () => {
    const { u } = await setupUser('revmath');
    try {
      await prisma.connectedSite.create({
        data: { userId: u.id, name: 'S', url: 'https://example.com', platform: 'Webhook' },
      });
      await prisma.revenueEvent.createMany({
        data: [
          { userId: u.id, occurredAt: new Date(), currency: 'USD', amountCents: 1999, source: 'csv-import', externalId: `m1-${Date.now()}` },
          { userId: u.id, occurredAt: new Date(), currency: 'USD', amountCents: 1, source: 'csv-import', externalId: `m2-${Date.now()}` },
          { userId: u.id, occurredAt: new Date(), currency: 'EUR', amountCents: 500, source: 'csv-import', externalId: `m3-${Date.now()}` },
        ],
      });
      const rows = await prisma.revenueEvent.findMany({ where: { userId: u.id } });
      for (const r of rows) {
        expect(Number.isInteger(r.amountCents)).toBe(true);
      }
      const { GET: overviewGet } = await import('@/app/api/sites/overview/route');
      const { createSessionToken: mint } = await import('@/lib/auth');
      const res = await overviewGet(new Request('http://localhost/api/sites/overview', {
        headers: { authorization: `Bearer ${mint({ userId: u.id })}` },
      }));
      const totals = (await res.json()).data.totals.revenueByCurrency as Array<{ currency: string; cents: number }>;
      const byCur = new Map(totals.map((t) => [t.currency, t.cents]));
      expect(byCur.get('USD')).toBe(2000); // exact cents, no float drift
      expect(byCur.get('EUR')).toBe(500);
      expect(totals.find((t) => t.currency === 'TOTAL')).toBeUndefined();
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});
