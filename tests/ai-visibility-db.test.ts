import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { buildCitationGaps } from '@/lib/ai-visibility/citation-gaps';
import { previewReadinessBlock, applyReadinessBlock } from '@/lib/ai-visibility/apply';
import { buildAiReferralStats } from '@/lib/ai-visibility/referrers';
import { persistDetectionResults, applyUserAction } from '@/lib/growth/opportunity-store';
import { restoreVersion } from '@/lib/content-versions';

// Phase 8 DB tests (real SQLite dev DB, temp users, cascade cleanup).

async function setupUser(tag: string) {
  const u = await prisma.user.create({ data: { email: `p8-${tag}-${Date.now()}@t.dev`, passwordHash: 'x' } });
  const site = await prisma.connectedSite.create({
    data: { userId: u.id, name: 'S', url: 'https://example.com', platform: 'WordPress', gscProperty: 'sc-https://example.com/' },
  });
  return { u, site };
}

const THIN_CONTENT = [
  '# Thin Post',
  '',
  'A short paragraph with little substance and no structure at all.',
].join('\n');

describe('citation loader: persist, dedupe, lifecycle', () => {
  it('creates rows once, preserves terminal states, isolates tenants', async () => {
    const { u, site } = await setupUser('loader');
    const other = await prisma.user.create({ data: { email: `p8-loader-other-${Date.now()}@t.dev`, passwordHash: 'x' } });
    try {
      await prisma.article.create({
        data: {
          userId: u.id, siteId: site.id, title: 'Thin CRM notes', slug: 'thin-crm',
          publishedUrl: 'https://example.com/thin-crm', content: THIN_CONTENT,
          status: 'PUBLISHED', intent: 'informational', targetKeyword: 'thin crm notes',
          updatedAt: new Date(),
        },
      });
      const comp = await prisma.competitor.create({ data: { userId: u.id, siteId: site.id, domain: 'rival.com' } });
      await prisma.competitorInsight.create({
        data: {
          userId: u.id, siteId: site.id, competitorId: comp.id, keyword: 'thin crm notes',
          competitorUrl: 'https://rival.com/thin-crm', position: 2,
          title: 'Rival thin CRM', headings: ['FAQ', 'Comparison'],
          wordCount: 1800, hasFaq: true, hasComparison: true, hasTable: true,
          commercialIntent: 'medium', source: 'SERP_PROVIDER',
        },
      });

      const first = await buildCitationGaps(u.id, site.id);
      expect(first.available).toBe(true);
      expect(first.items.length).toBeGreaterThan(0);
      expect(first.items.every((i) => i.category === 'ai-visibility' && i.source === 'ai-visibility')).toBe(true);

      // Identity = one row per (article × action surface): gap variants that
      // recommend the same action dedupe to a single queue row by design.
      const s1 = await persistDetectionResults(u.id, site.id, first.items);
      const distinctKeys = new Set(
        first.items.map((i) => ['ai-visibility', i.actionType, i.targetKind, i.targetId].join(':')),
      );
      expect(s1.created).toBe(distinctKeys.size);
      expect(s1.created).toBeLessThanOrEqual(first.items.length);
      const s2 = await persistDetectionResults(u.id, site.id, first.items);
      expect(s2.created).toBe(0);

      // Other tenant sees nothing.
      const foreign = await buildCitationGaps(other.id, null);
      expect(foreign.items).toHaveLength(0);

      // Terminal rows survive refresh.
      const row = await prisma.growthOpportunity.findFirst({ where: { userId: u.id, category: 'ai-visibility' } });
      expect(row).not.toBeNull();
      await applyUserAction(u.id, row!.id, { kind: 'dismiss', reason: 'not-now' });
      const s3 = await persistDetectionResults(u.id, site.id, first.items);
      expect(s3.created).toBe(0);
      const after = await prisma.growthOpportunity.findFirst({ where: { id: row!.id } });
      expect(after?.status).toBe('DISMISSED');
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
      await prisma.user.delete({ where: { id: other.id } }).catch(() => {});
    }
  }, 60_000);
});

describe('readiness apply: preview, version, rollback, audit', () => {
  it('previews without writing, applies with snapshot, restores cleanly', async () => {
    const { u } = await setupUser('apply');
    try {
      const article = await prisma.article.create({
        data: {
          userId: u.id, title: 'FAQ-less guide', slug: 'faq-less', content: THIN_CONTENT,
          status: 'DRAFT', intent: 'informational',
        },
      });
      // No extractable Q&A → honest 409, nothing written.
      await expect(previewReadinessBlock(u.id, article.id, 'add-faq')).rejects.toMatchObject({ statusCode: 409 });
      expect((await prisma.article.findUnique({ where: { id: article.id } }))?.content).toBe(THIN_CONTENT);

      await prisma.article.update({
        where: { id: article.id },
        data: { content: `${THIN_CONTENT}\n\n## Overview\n\nSome body text here for length.\n\n## FAQ\n\n### What is this?\n\nThis is a sufficiently long answer paragraph that explains the topic in reasonable detail for readers.` },
      });
      const preview = await previewReadinessBlock(u.id, article.id, 'add-faq');
      expect(preview.markdown).toContain('## Frequently asked questions');
      expect(preview.markdown).toContain('### What is this?');
      const before = (await prisma.article.findUnique({ where: { id: article.id } }))?.content;
      expect(before).not.toContain('Frequently asked questions');

      const res = await applyReadinessBlock(u.id, article.id, 'add-faq', null);
      expect(res.applied).toBe(true);
      expect(res.version).toBeGreaterThan(0);
      const versions = await prisma.articleVersion.findMany({ where: { articleId: article.id }, orderBy: { version: 'desc' } });
      expect(versions.length).toBeGreaterThanOrEqual(1);
      expect(versions[versions.length - 1].label).toContain('before-readiness-add-faq');

      await restoreVersion(u.id, article.id, versions[versions.length - 1].id);
      expect((await prisma.article.findUnique({ where: { id: article.id } }))?.content).toBe(before);

      // Foreign article rejected without leaking.
      const stranger = await prisma.user.create({ data: { email: `p8-apply-stranger-${Date.now()}@t.dev`, passwordHash: 'x' } });
      try {
        await expect(previewReadinessBlock(stranger.id, article.id, 'add-faq')).rejects.toMatchObject({ statusCode: 404 });
      } finally {
        await prisma.user.delete({ where: { id: stranger.id } }).catch(() => {});
      }
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);

  it('audits execution against the linked opportunity', async () => {
    const { u } = await setupUser('audit');
    try {
      const article = await prisma.article.create({
        data: {
          userId: u.id, title: 'Takeaway post', slug: 'takeaway', excerpt: 'A solid excerpt stating the conclusion clearly here.',
          content: `${THIN_CONTENT}\n\n## Overview\n\nBody text.\n\n## Details\n\nMore body text.`,
          status: 'DRAFT', intent: 'informational',
        },
      });
      const opp = await prisma.growthOpportunity.create({
        data: {
          userId: u.id, key: `test:aivis:${article.id}`, category: 'ai-visibility',
          actionType: 'optimize', title: 't', description: 't', status: 'NEW', payload: {},
        },
      });
      await applyReadinessBlock(u.id, article.id, 'add-takeaways', opp.id);
      const logged = await prisma.opportunityAction.findFirst({
        where: { userId: u.id, opportunityId: opp.id, action: 'EXECUTE' },
      });
      expect(logged).not.toBeNull();
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});

describe('AI referrer attribution (DB)', () => {
  it('classifies observed referrers and joins revenue honestly', async () => {
    const { u } = await setupUser('ref');
    try {
      const article = await prisma.article.create({
        data: { userId: u.id, title: 'A', slug: 'a', content: 'x', status: 'PUBLISHED', intent: 'commercial' },
      });
      const camp = await prisma.affiliateCampaign.create({
        data: { userId: u.id, name: 'C', productName: 'P', affiliateUrl: 'https://example.com/aff' },
      });
      const link = await prisma.link.create({
        data: { userId: u.id, url: 'https://example.com/aff', urlNormalized: 'https://example.com/aff', affiliate: true, campaignId: camp.id },
      });
      await prisma.affiliateClick.createMany({
        data: [
          { userId: u.id, linkId: link.id, campaignId: camp.id, articleId: article.id, referrer: 'https://chatgpt.com/share/abc' },
          { userId: u.id, linkId: link.id, campaignId: camp.id, articleId: article.id, referrer: 'https://www.perplexity.ai/search?q=x' },
          { userId: u.id, linkId: link.id, campaignId: camp.id, articleId: article.id, referrer: 'https://www.google.com/search?q=x' },
          { userId: u.id, linkId: link.id, campaignId: camp.id, articleId: article.id, referrer: null },
        ],
      });
      await prisma.revenueEvent.create({
        data: {
          userId: u.id, campaignId: camp.id, linkId: link.id, articleId: article.id,
          occurredAt: new Date(), currency: 'USD', amountCents: 2500,
          source: 'csv-import', externalId: 'ai-rev-1',
        },
      });

      const clicks = await prisma.affiliateClick.findMany({
        where: { userId: u.id }, select: { referrer: true, articleId: true, campaignId: true },
      });
      const revenues = await prisma.revenueEvent.findMany({
        where: { userId: u.id }, select: { articleId: true, campaignId: true, currency: true, amountCents: true },
      });
      const stats = buildAiReferralStats(clicks, revenues);
      expect(stats.hasData).toBe(true);
      expect(stats.totalClicks).toBe(4);
      expect(stats.classifiedAiClicks).toBe(2);
      expect(stats.missingReferrerClicks).toBe(1);
      const gpt = stats.bySource.find((s) => s.sourceId === 'chatgpt');
      expect(gpt?.clicks).toBe(1);
      expect(gpt?.articleIds).toContain(article.id);
      // Revenue overlaps the same article+campaign → attributed, per currency.
      const usd = gpt?.verified.find((v) => v.currency === 'USD');
      expect(usd?.cents).toBe(2500);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});
