import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { createSessionToken } from '@/lib/auth';
import { GET as overviewGet } from '@/app/api/sites/overview/route';
import { GET as commandGet } from '@/app/api/growth/command/route';

// Phase 11 §4–6, §51: multi-site isolation, health, cross-site summary.

process.env['AUTH_SECRET'] ??= 'test-only-auth-secret-for-vitest-phase11';

async function setupUser(tag: string) {
  const u = await prisma.user.create({ data: { email: `p11m-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@t.dev`, passwordHash: 'x' } });
  return { u, token: createSessionToken({ userId: u.id }) };
}

const get = (token: string, url: string) =>
  new Request(url, { headers: { authorization: `Bearer ${token}` } });

describe('site overview', () => {
  it('reports per-site health and per-currency totals without merging money', async () => {
    const { u, token } = await setupUser('ov');
    try {
      const healthy = await prisma.connectedSite.create({
        data: {
          userId: u.id, name: 'Healthy', url: 'https://healthy.example.com', platform: 'WordPress',
          apiKey: 'encrypted', gscProperty: 'sc-https://healthy.example.com/',
          gscLastSyncAt: new Date(), gscLastSyncStatus: 'ok', automationLevel: 'review',
        },
      });
      const bare = await prisma.connectedSite.create({
        data: { userId: u.id, name: 'Bare', url: 'https://bare.example.com', platform: 'WordPress' },
      });
      const a = await prisma.article.create({
        data: {
          userId: u.id, siteId: healthy.id, title: 'Fresh post', slug: `fresh-${Date.now()}`,
          content: '# Fresh post\n\nCurrent body text here.', status: 'PUBLISHED', updatedAt: new Date(),
        },
      });
      await prisma.revenueEvent.createMany({
        data: [
          { userId: u.id, articleId: a.id, occurredAt: new Date(), currency: 'USD', amountCents: 1000, source: 'csv-import', externalId: `o1-${Date.now()}` },
          { userId: u.id, articleId: a.id, occurredAt: new Date(), currency: 'EUR', amountCents: 500, source: 'csv-import', externalId: `o2-${Date.now()}` },
        ],
      });
      const res = await overviewGet(get(token, 'http://localhost/api/sites/overview'));
      expect(res.status).toBe(200);
      const json = await res.json();
      const { sites, totals } = json.data;
      expect(sites).toHaveLength(2);
      const byId = new Map(sites.map((s: { id: string }) => [s.id, s]));
      // Thin fixture article → readiness attention (honest signal, not a bug).
      expect(byId.get(healthy.id).areas.gsc.state).toBe('healthy');
      expect(byId.get(healthy.id).areas.publishing.state).toBe('healthy');
      expect(byId.get(healthy.id).areas.revenue.state).toBe('healthy');
      expect(byId.get(healthy.id).areas.aiVisibility.state).toBe('attention');
      expect(byId.get(healthy.id).attentionCount).toBe(1);
      expect(byId.get(bare.id).areas.gsc.state).toBe('disconnected');
      expect(byId.get(bare.id).areas.content.state).toBe('limited');
      // Exactly 1 attention: WordPress without credentials (revenue is
      // portfolio-healthy, everything else is limited-data, not attention).
      expect(byId.get(bare.id).areas.publishing.state).toBe('attention');
      expect(byId.get(bare.id).attentionCount).toBe(1);
      // Revenue per currency, never converted.
      const byCur = new Map(totals.revenueByCurrency.map((r: { currency: string; cents: number }) => [r.currency, r.cents]));
      expect(byCur.get('USD')).toBe(1000);
      expect(byCur.get('EUR')).toBe(500);
      expect(totals.sites).toBe(2);
      expect(totals.healthy).toBe(0);
      expect(totals.needingAttention).toBe(2);
      void bare;
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);

  it('isolates tenants and scopes command data per site', async () => {
    const mine = await setupUser('mine');
    const theirs = await setupUser('theirs');
    try {
      const mySite = await prisma.connectedSite.create({
        data: { userId: mine.u.id, name: 'Mine', url: 'https://mine.example.com', platform: 'WordPress' },
      });
      const theirSite = await prisma.connectedSite.create({
        data: { userId: theirs.u.id, name: 'Theirs', url: 'https://theirs.example.com', platform: 'WordPress' },
      });
      const mineRes = await overviewGet(get(mine.token, 'http://localhost/api/sites/overview'));
      expect((await mineRes.json()).data.sites).toHaveLength(1);
      const cmdAll = await commandGet(get(mine.token, 'http://localhost/api/growth/command'));
      expect((await cmdAll.json()).data.freshness.siteCount).toBe(1);
      const cmdScoped = await commandGet(get(mine.token, `http://localhost/api/growth/command?siteId=${mySite.id}`));
      expect((await cmdScoped.json()).data.freshness.siteCount).toBe(1);
      // Foreign site id fails closed (no existence leak).
      const foreign = await commandGet(get(mine.token, `http://localhost/api/growth/command?siteId=${theirSite.id}`));
      expect(foreign.status).toBe(403);
      void mySite;
    } finally {
      await prisma.user.delete({ where: { id: mine.u.id } }).catch(() => {});
      await prisma.user.delete({ where: { id: theirs.u.id } }).catch(() => {});
    }
  }, 60_000);

  it('separates GSC, revenue, and autopilot state per site', async () => {
    const { u, token } = await setupUser('sep');
    try {
      const s1 = await prisma.connectedSite.create({
        data: {
          userId: u.id, name: 'S1', url: 'https://s1.example.com', platform: 'WordPress',
          gscProperty: 'sc-https://s1.example.com/', gscLastSyncAt: new Date(), gscLastSyncStatus: 'ok',
          automationLevel: 'autopilot', agentPermissions: { paused: true, pauseReason: 'test' } as never,
        },
      });
      const s2 = await prisma.connectedSite.create({
        data: { userId: u.id, name: 'S2', url: 'https://s2.example.com', platform: 'WordPress', automationLevel: 'assist' },
      });
      const a1 = await prisma.article.create({
        data: { userId: u.id, siteId: s1.id, title: 'A1', slug: `a1-${Date.now()}`, content: 'x', status: 'PUBLISHED' },
      });
      await prisma.revenueEvent.create({
        data: { userId: u.id, articleId: a1.id, occurredAt: new Date(), currency: 'USD', amountCents: 700, source: 'csv-import', externalId: `s-${Date.now()}` },
      });
      const json = await (await overviewGet(get(token, 'http://localhost/api/sites/overview'))).json();
      const byId = new Map(json.data.sites.map((s: { id: string }) => [s.id, s]));
      // GSC bound to s1 only; s2 shows disconnected.
      expect(byId.get(s1.id).areas.gsc.state).toBe('healthy');
      expect(byId.get(s2.id).areas.gsc.state).toBe('disconnected');
      // Autopilot paused on s1, manual on s2 — independent states.
      expect(byId.get(s1.id).areas.autopilot.state).toBe('attention');
      expect(byId.get(s2.id).areas.autopilot.state).toBe('limited');
      // Scoped command attributes s1's revenue; s2 shows none.
      const c1 = await (await commandGet(get(token, `http://localhost/api/growth/command?siteId=${s1.id}`))).json();
      expect(c1.data.metrics.verifiedRevenue30d.cents).toBe(700);
      const c2 = await (await commandGet(get(token, `http://localhost/api/growth/command?siteId=${s2.id}`))).json();
      expect(c2.data.metrics.verifiedRevenue30d.cents).toBeNull();
      void s2;
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});

describe('performance spot-checks (bounded, honest numbers)', () => {
  it('serves overview + command for a 10-site portfolio in reasonable time', async () => {
    const { u, token } = await setupUser('perf');
    try {
      for (let i = 0; i < 10; i++) {
        const s = await prisma.connectedSite.create({
          data: {
            userId: u.id, name: `Site ${i}`, url: `https://perf${i}.example.com`, platform: 'WordPress',
            gscProperty: i % 2 === 0 ? `sc-https://perf${i}.example.com/` : null,
            gscLastSyncAt: i % 2 === 0 ? new Date() : null, gscLastSyncStatus: i % 2 === 0 ? 'ok' : null,
          },
        });
        await prisma.article.create({
          data: {
            userId: u.id, siteId: s.id, title: `Post ${i}`, slug: `perf-${i}-${Date.now()}`,
            content: `# Post ${i}\n\nBody text for performance testing purposes here.`,
            status: 'PUBLISHED', updatedAt: new Date(),
          },
        });
        await prisma.growthOpportunity.create({
          data: {
            userId: u.id, siteId: s.id, key: `p11perf:${i}:${Date.now()}`,
            category: 'seo', actionType: 'optimize', title: `Opp ${i}`, description: 'D',
            priorityScore: 50 + i, impact: 50, confidence: 'medium', effort: 'low',
            status: 'NEW', targetKind: 'article', targetId: s.id, payload: {},
          },
        });
      }
      const t0 = Date.now();
      const ov = await overviewGet(get(token, 'http://localhost/api/sites/overview'));
      const tOverview = Date.now() - t0;
      expect(ov.status).toBe(200);
      expect((await ov.json()).data.totals.sites).toBe(10);
      const t1 = Date.now();
      const cmd = await commandGet(get(token, 'http://localhost/api/growth/command'));
      const tCommand = Date.now() - t1;
      expect(cmd.status).toBe(200);
      console.log(`[perf] 10 sites: overview ${tOverview}ms, command ${tCommand}ms`);
      // Generous bounds for shared dev hardware — documents scale, not speed.
      expect(tOverview).toBeLessThan(30_000);
      expect(tCommand).toBeLessThan(30_000);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 120_000);
});
