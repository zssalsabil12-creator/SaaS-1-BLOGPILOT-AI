import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { getRevenueOverview, getEntityPerformance, getReconcile } from '@/lib/revenue/analytics';

// Phase 6 overview tests (real SQLite dev DB, temp users, cascade cleanup).

const day = 86_400_000;

async function setupUser(tag: string) {
  const u = await prisma.user.create({ data: { email: `p6o-${tag}-${Date.now()}@t.dev`, passwordHash: 'x' } });
  const site = await prisma.connectedSite.create({
    data: { userId: u.id, name: 'S', url: 'https://example.com', platform: 'WordPress', gscProperty: 'sc-https://example.com/' },
  });
  const a1 = await prisma.article.create({
    data: { userId: u.id, siteId: site.id, title: 'Money maker', slug: 'money-maker', publishedUrl: 'https://example.com/money-maker', content: 'x', status: 'PUBLISHED', intent: 'commercial' },
  });
  const a2 = await prisma.article.create({
    data: { userId: u.id, siteId: site.id, title: 'Slow burner', slug: 'slow-burner', publishedUrl: 'https://example.com/slow-burner', content: 'y', status: 'PUBLISHED', intent: 'commercial' },
  });
  const camp = await prisma.affiliateCampaign.create({
    data: { userId: u.id, name: 'C', productName: 'Widget', affiliateUrl: 'https://example.com/w' },
  });
  const link = await prisma.link.create({
    data: { userId: u.id, url: 'https://example.com/w', urlNormalized: 'https://example.com/w', affiliate: true, campaignId: camp.id },
  });
  return { u, site, a1, a2, camp, link };
}

describe('revenue overview', () => {
  it('separates currencies, trends, movers, risk, and quality', async () => {
    const { u, a1, a2, camp, link } = await setupUser('a');
    try {
      const now = Date.now();
      // a1: declining USD revenue (verified, external ids).
      await prisma.revenueEvent.createMany({
        data: [
          { userId: u.id, campaignId: camp.id, linkId: link.id, articleId: a1.id, occurredAt: new Date(now - 40 * day), currency: 'USD', amountCents: 20000, source: 'csv-import', externalId: 'a1-prev' },
          { userId: u.id, campaignId: camp.id, linkId: link.id, articleId: a1.id, occurredAt: new Date(now - 5 * day), currency: 'USD', amountCents: 5000, source: 'csv-import', externalId: 'a1-cur' },
          // EUR revenue without article mapping (partial attribution).
          { userId: u.id, campaignId: camp.id, occurredAt: new Date(now - 5 * day), currency: 'EUR', amountCents: 3000, source: 'csv-import', externalId: 'eur-1' },
        ],
      });
      // a2: growing from zero (no prior → null trend, still listed when verified).
      await prisma.revenueEvent.create({
        data: { userId: u.id, articleId: a2.id, occurredAt: new Date(now - 3 * day), currency: 'USD', amountCents: 1500, source: 'manual' },
      });
      await prisma.affiliateClick.createMany({
        data: [
          ...Array.from({ length: 30 }, (_, i) => ({ userId: u.id, linkId: link.id, campaignId: camp.id, articleId: a1.id, createdAt: new Date(now - (i % 20) * day) })),
          ...Array.from({ length: 40 }, (_, i) => ({ userId: u.id, linkId: link.id, campaignId: camp.id, articleId: a1.id, createdAt: new Date(now - (30 + (i % 20)) * day) })),
        ],
      });

      const over = await getRevenueOverview(u.id, 28);
      expect(over.days).toBe(28);
      // Multi-currency kept separate.
      const currencies = over.totals.map((t) => t.currency).sort();
      expect(currencies).toEqual(['EUR', 'USD']);
      const usd = over.trend.byCurrency.find((c) => c.currency === 'USD');
      expect(usd?.cents).toBe(6500);
      expect(usd?.changePct).toBeCloseTo(((6500 - 20000) / 20000) * 100, 5);
      // EPC is verified-only and explicit per currency.
      expect(over.trend.epc.find((e) => e.currency === 'USD')).toBeDefined();
      // Top articles carry verified money objects with currency.
      const top = over.topArticles.find((a) => a.articleId === a1.id);
      expect(top?.revenue.find((r) => r.currency === 'USD')?.cents).toBe(5000);
      // Decliners listed; growers only with prior baseline (a2 has none → absent).
      expect(over.decliners.some((d) => d.articleId === a1.id)).toBe(true);
      // At-risk fires for the measured decline.
      expect(over.atRisk.some((r) => r.articleId === a1.id)).toBe(true);
      // Quality: partial share from the EUR row (no article).
      expect(over.quality.partialSharePct).toBeGreaterThan(0);
      expect(over.quality.multiCurrency).toBe(true);
      expect(over.quality.warnings.length).toBeGreaterThan(0);
      // Campaign EPC uses verified revenue ÷ real clicks.
      const campRow = over.topCampaigns.find((c) => c.campaignId === camp.id);
      expect(campRow?.epc.find((e) => e.currency === 'USD')).toBeDefined();
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
    }
  }, 60_000);

  it('reconciles clicks without revenue and revenue without clicks', async () => {
    const { u, a1, camp, link } = await setupUser('b');
    try {
      const now = Date.now();
      await prisma.affiliateClick.createMany({
        data: Array.from({ length: 12 }, () => ({ userId: u.id, linkId: link.id, campaignId: camp.id, articleId: a1.id, createdAt: new Date(now - 2 * day) })),
      });
      await prisma.revenueEvent.create({
        data: { userId: u.id, campaignId: camp.id, occurredAt: new Date(now - 2 * day), currency: 'USD', amountCents: 4200, source: 'csv-import', externalId: 'orphan-rev' },
      });
      const rec = await getReconcile(u.id, 28);
      // Revenue references the campaign but not the link: the campaign is
      // reconciled, the link row still shows clicks without link-level
      // revenue — link-level attribution stays honest.
      expect(rec.clicksWithoutRevenue).toHaveLength(1);
      expect(rec.clicksWithoutRevenue[0].kind).toBe('link');
      expect(rec.clicksWithoutRevenue[0].clicks).toBe(12);
      await prisma.revenueEvent.create({
        data: { userId: u.id, occurredAt: new Date(now - 2 * day), currency: 'USD', amountCents: 100, source: 'manual' },
      });
      const rec2 = await getReconcile(u.id, 28);
      expect(rec2.revenueWithoutClicks.length).toBe(1);
      expect(rec2.revenueWithoutClicks[0].amount.cents).toBe(100);
      expect(rec2.qualityBreakdown.UNATTRIBUTED).toBe(1);
      expect(rec2.notes.join(' ').toLowerCase()).toContain('report with delays');
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
    }
  }, 60_000);

  it('drills into article/campaign/link performance with tenant isolation', async () => {
    const { u, a1, camp, link } = await setupUser('c');
    const other = await prisma.user.create({ data: { email: `p6o-c2-${Date.now()}@t.dev`, passwordHash: 'x' } });
    try {
      const now = Date.now();
      await prisma.affiliateClick.createMany({
        data: Array.from({ length: 10 }, () => ({ userId: u.id, linkId: link.id, campaignId: camp.id, articleId: a1.id, createdAt: new Date(now - 2 * day) })),
      });
      await prisma.revenueEvent.create({
        data: { userId: u.id, campaignId: camp.id, linkId: link.id, articleId: a1.id, occurredAt: new Date(now - 2 * day), currency: 'USD', amountCents: 2500, source: 'csv-import', externalId: 'perf-1' },
      });
      const perf = await getEntityPerformance(u.id, 'article', a1.id, 28);
      expect(perf?.label).toBe('Money maker');
      expect(perf?.clicks).toBe(10);
      expect(perf?.revenue).toEqual([{ currency: 'USD', cents: 2500, formatted: '25.00 USD' }]);
      expect(perf?.epc).toEqual([{ currency: 'USD', epc: 2.5 }]);
      expect(perf?.quality).toBe('VERIFIED');
      expect(perf?.related.some((r) => r.kind === 'campaign' && r.id === camp.id)).toBe(true);
      const campPerf = await getEntityPerformance(u.id, 'campaign', camp.id, 28);
      expect(campPerf?.related.some((r) => r.kind === 'article' && r.id === a1.id)).toBe(true);
      const linkPerf = await getEntityPerformance(u.id, 'link', link.id, 28);
      expect(linkPerf?.clicks).toBe(10);
      // Foreign access fails closed.
      expect(await getEntityPerformance(other.id, 'article', a1.id, 28)).toBeNull();
      expect(await getEntityPerformance(u.id, 'article', 'nonexistent', 28)).toBeNull();
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
      await prisma.user.delete({ where: { id: other.id } });
    }
  }, 60_000);
});
