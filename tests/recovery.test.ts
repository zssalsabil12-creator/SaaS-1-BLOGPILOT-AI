import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { buildRecoveryBrief } from '@/lib/recovery/brief';
import { applyRecoveryActions } from '@/lib/recovery/apply';
import { measureRecovery } from '@/lib/recovery/measure';
import { applyUserAction } from '@/lib/growth/opportunity-store';
import { restoreVersion } from '@/lib/content-versions';

// Phase 6 recovery tests (real SQLite dev DB, temp users, cascade cleanup).

const day = 86_400_000;

async function setupDecliningArticle(tag: string) {
  const u = await prisma.user.create({ data: { email: `p6r-${tag}-${Date.now()}@t.dev`, passwordHash: 'x' } });
  const site = await prisma.connectedSite.create({
    data: { userId: u.id, name: 'S', url: 'https://example.com', platform: 'WordPress', gscProperty: 'sc-https://example.com/' },
  });
  const article = await prisma.article.create({
    data: {
      userId: u.id, siteId: site.id, title: 'Best espresso machines review',
      slug: 'best-espresso', publishedUrl: 'https://example.com/best-espresso',
      content: 'Intro.\n\n## Overview\n\nEspresso machines unboxed and tested daily.\n\n## FAQ\n\nCommon questions answered.\n\nThat wraps up this week.',
      status: 'PUBLISHED', intent: 'commercial', targetKeyword: 'best espresso machine',
    },
  });
  const campaign = await prisma.affiliateCampaign.create({
    data: {
      userId: u.id, name: 'Esp Camp', productName: 'Espresso Machine Pro',
      affiliateUrl: 'https://example.com/aff?e=1', country: 'US',
    },
  });
  const link = await prisma.link.create({
    data: {
      userId: u.id, url: 'https://example.com/aff?e=1', urlNormalized: 'https://example.com/aff?e=1',
      affiliate: true, campaignId: campaign.id, targetKeyword: 'espresso machine',
    },
  });
  const now = Date.now();
  // GSC halves are data-driven: 14 recent rows (0–13d) + 14 older rows.
  // Older rows sit 30–43d back so the 28d calendar halves used by clicks
  // and revenue see them as "previous window".
  const snaps = [];
  for (let ago = 43; ago >= 30; ago--) {
    snaps.push({ userId: u.id, siteId: site.id, date: new Date(now - ago * day), dimension: 'page', key: 'https://example.com/best-espresso', windowDays: 1, clicks: 37, impressions: 600, ctr: 37 / 600, position: 4 });
  }
  for (let ago = 13; ago >= 0; ago--) {
    snaps.push({ userId: u.id, siteId: site.id, date: new Date(now - ago * day), dimension: 'page', key: 'https://example.com/best-espresso', windowDays: 1, clicks: 24, impressions: 620, ctr: 24 / 620, position: 11 });
  }
  await prisma.gscSnapshot.createMany({ data: snaps });
  // Clicks: 60 → 20. Revenue: $90 → $30 (USD). Previous-window data sits
  // beyond the 28d split so calendar comparisons see the real decline.
  await prisma.affiliateClick.createMany({
    data: [
      ...Array.from({ length: 60 }, (_, i) => ({ userId: u.id, linkId: link.id, campaignId: campaign.id, articleId: article.id, createdAt: new Date(now - (30 + (i % 14)) * day) })),
      ...Array.from({ length: 20 }, (_, i) => ({ userId: u.id, linkId: link.id, campaignId: campaign.id, articleId: article.id, createdAt: new Date(now - (i % 14) * day) })),
    ],
  });
  await prisma.revenueEvent.createMany({
    data: [
      { userId: u.id, campaignId: campaign.id, linkId: link.id, articleId: article.id, occurredAt: new Date(now - 35 * day), currency: 'USD', amountCents: 9000, source: 'csv-import', externalId: 'decline-prev' },
      { userId: u.id, campaignId: campaign.id, linkId: link.id, articleId: article.id, occurredAt: new Date(now - 5 * day), currency: 'USD', amountCents: 3000, source: 'csv-import', externalId: 'decline-cur' },
    ],
  });
  return { u, site, article, campaign, link };
}

describe('recovery brief', () => {
  it('separates measured evidence from recommendations with executable flags', async () => {
    const { u, article } = await setupDecliningArticle('brief');
    try {
      const brief = await buildRecoveryBrief(u.id, article.id);
      expect(brief).not.toBeNull();
      expect(brief?.priority).toBe('high');
      const labels = brief?.evidence.map((e) => e.label) ?? [];
      expect(labels).toContain('Search position');
      expect(labels).toContain('Affiliate clicks (30d vs prior)');
      expect(labels).toContain('Verified revenue (30d vs prior)');
      const pos = brief?.evidence.find((e) => e.label === 'Search position');
      expect(pos?.before).toContain('#4');
      expect(pos?.after).toContain('#11');
      const actions = new Map((brief?.recommendations ?? []).map((r) => [r.action, r]));
      expect(actions.get('REFRESH_CONTENT')?.executable).toBe(false);
      expect(actions.get('IMPROVE_CTA')?.executable).toBe(true);
      expect(actions.get('UPDATE_METADATA')?.executable).toBe(true);
      expect(actions.get('IMPROVE_INTERNAL_LINKS')?.executable).toBe(false);
      expect(brief?.baseline.affiliateClicks30d).toBe(20);
      expect(brief?.baseline.verifiedCents30d).toBe(3000);
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
    }
  }, 60_000);

  it('returns null for foreign articles', async () => {
    const a = await setupDecliningArticle('brief-a');
    const b = await prisma.user.create({ data: { email: `p6r-brief-b-${Date.now()}@t.dev`, passwordHash: 'x' } });
    try {
      expect(await buildRecoveryBrief(b.id, a.article.id)).toBeNull();
    } finally {
      await prisma.user.delete({ where: { id: a.u.id } });
      await prisma.user.delete({ where: { id: b.id } });
    }
  }, 60_000);
});

describe('recovery apply + measure', () => {
  it('applies versioned changes, tracks the opportunity, measures honestly', async () => {
    const { u, article, campaign } = await setupDecliningArticle('apply');
    try {
      const opp = await prisma.growthOpportunity.create({
        data: {
          userId: u.id, key: `test:recovery:${article.id}`, category: 'recovery',
          actionType: 'refresh', title: 'Recover revenue', description: 'test',
          priority: 'high', priorityScore: 80, impact: 80, confidence: 'high',
          effort: 'medium', status: 'NEW', source: 'revenue-engine',
          targetKind: 'article', targetId: article.id, payload: {},
        },
      });

      const res = await applyRecoveryActions(u.id, opp.id, article.id, [
        { action: 'IMPROVE_CTA', block: 'cta', campaignId: campaign.id },
        { action: 'UPDATE_METADATA' },
        { action: 'REFRESH_CONTENT' },
      ]);
      expect(res.failed).toHaveLength(0);
      expect(res.manual).toContain('REFRESH_CONTENT');
      expect(res.applied.map((a) => a.action).sort()).toEqual(['IMPROVE_CTA', 'UPDATE_METADATA']);
      expect(res.version).toBeGreaterThan(0);

      const after = await prisma.article.findUnique({ where: { id: article.id } });
      expect(after?.content).toContain('/api/aff/');
      expect(after?.excerpt).toBeTruthy();

      const oppAfter = await prisma.growthOpportunity.findUnique({ where: { id: opp.id } });
      expect(oppAfter?.status).toBe('IN_PROGRESS');
      const execRow = await prisma.opportunityAction.findFirst({
        where: { userId: u.id, opportunityId: opp.id, action: 'EXECUTE' },
        orderBy: { createdAt: 'desc' },
      });
      expect(execRow).not.toBeNull();
      expect((execRow?.result as { recoveryAppliedAt?: string } | null)?.recoveryAppliedAt).toBeTruthy();

      // Rollback restores the pre-apply snapshot.
      const versions = await prisma.articleVersion.findMany({ where: { articleId: article.id }, orderBy: { version: 'desc' } });
      expect(versions.length).toBeGreaterThanOrEqual(2);
      await restoreVersion(u.id, article.id, versions[versions.length - 1].id);
      const rolled = await prisma.article.findUnique({ where: { id: article.id } });
      expect(rolled?.content).not.toContain('/api/aff/');

      // Complete, then measure: structure + warnings, no causal claims.
      await applyUserAction(u.id, opp.id, { kind: 'complete' });
      const m = await measureRecovery(u.id, opp.id);
      expect(m).not.toBeNull();
      expect(m?.metrics.map((x) => x.label)).toEqual(
        expect.arrayContaining(['Search position', 'Affiliate clicks', 'Verified revenue']),
      );
      expect(m?.warnings.length).toBeGreaterThan(0); // < 7 days since apply
      expect(JSON.stringify(m)).not.toContain('caused');
      expect(JSON.stringify(m)).not.toContain('increased revenue by');
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
    }
  }, 90_000);

  it('rejects foreign opportunity/article ids without leaking', async () => {
    const a = await setupDecliningArticle('iso-a');
    const b = await prisma.user.create({ data: { email: `p6r-iso-b-${Date.now()}@t.dev`, passwordHash: 'x' } });
    try {
      await expect(
        applyRecoveryActions(b.id, 'nonexistent', a.article.id, [{ action: 'IMPROVE_CTA' }]),
      ).rejects.toMatchObject({ statusCode: 404 });
      await expect(
        applyRecoveryActions(a.u.id, null, 'nonexistent', [{ action: 'IMPROVE_CTA' }]),
      ).rejects.toMatchObject({ statusCode: 404 });
    } finally {
      await prisma.user.delete({ where: { id: a.u.id } });
      await prisma.user.delete({ where: { id: b.id } });
    }
  }, 60_000);

  it('measure 404s without a recovery record', async () => {
    const { u, article } = await setupDecliningArticle('m404');
    try {
      const opp = await prisma.growthOpportunity.create({
        data: {
          userId: u.id, key: `test:norecord:${article.id}`, category: 'recovery',
          actionType: 'refresh', title: 't', description: 't', status: 'NEW', payload: {},
        },
      });
      expect(await measureRecovery(u.id, opp.id)).toBeNull();
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
    }
  }, 60_000);
});
