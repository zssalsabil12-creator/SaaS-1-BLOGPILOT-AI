import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { previewMonetizationBlock, applyMonetizationBlock } from '@/lib/monetization/apply';
import { restoreVersion, listVersions } from '@/lib/content-versions';

// Phase 5 apply-flow tests (real SQLite dev DB, temp users, cascade cleanup).

async function setupUser(tag: string) {
  const u = await prisma.user.create({ data: { email: `p5w-${tag}-${Date.now()}@t.dev`, passwordHash: 'x' } });
  const campaign = await prisma.affiliateCampaign.create({
    data: {
      userId: u.id, name: 'Esp Camp', productName: 'Espresso Machine Pro',
      affiliateUrl: 'https://example.com/aff?e=1', country: 'US', targetAudience: 'home baristas',
    },
  });
  await prisma.link.create({
    data: {
      userId: u.id, url: 'https://example.com/aff?e=1', urlNormalized: 'https://example.com/aff?e=1',
      affiliate: true, campaignId: campaign.id, targetKeyword: 'espresso machine pro',
    },
  });
  const article = await prisma.article.create({
    data: {
      userId: u.id, title: 'Espresso Machine Pro review', status: 'DRAFT',
      intent: 'commercial', targetKeyword: 'espresso machine pro review',
      content: 'Intro to home espresso.\n\n## Comparison\n\nMachine A vs Machine B on pressure.\n\n## Verdict\n\nOur take after testing.',
    },
  });
  return { u, campaign, article };
}

describe('monetization apply flow', () => {
  it('previews without writing, applies with version + audit, blocks duplicates', async () => {
    const { u, campaign, article } = await setupUser('a');
    try {
      const preview = await previewMonetizationBlock(u.id, {
        articleId: article.id, campaignId: campaign.id, block: 'product-box',
      });
      expect(preview.markdown).toContain('Espresso Machine Pro');
      expect(preview.markdown).toContain('Disclosure:');
      expect(preview.markdown).not.toContain('Price:');
      expect(preview.trackedUrl).toContain('/api/aff/');
      // Preview writes nothing.
      expect((await prisma.article.findUnique({ where: { id: article.id } }))?.content).not.toContain('Disclosure:');

      const applied = await applyMonetizationBlock(u.id, {
        articleId: article.id, campaignId: campaign.id, block: 'product-box',
      });
      expect(applied.applied).toBe(true);
      expect(applied.version).toBeGreaterThan(0);
      const after = await prisma.article.findUnique({ where: { id: article.id } });
      expect(after?.content).toContain('Disclosure:');
      expect(after?.content).toContain(preview.trackedUrl);

      const versions = await listVersions(u.id, article.id);
      expect(versions.length).toBeGreaterThanOrEqual(1);
      expect(versions[0].label).toContain('before-monetize-product-box');

      const audit = await prisma.opportunityAction.count({ where: { userId: u.id, action: 'EXECUTE' } });
      expect(audit).toBe(0); // no opportunity linked → no audit row, still logged to agent governance

      // Duplicate placement of the same hop is rejected.
      await expect(
        previewMonetizationBlock(u.id, { articleId: article.id, campaignId: campaign.id, block: 'link' }),
      ).rejects.toThrow(/already placed/);
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
    }
  }, 60_000);

  it('restores the pre-apply snapshot (undo)', async () => {
    const { u, campaign, article } = await setupUser('b');
    try {
      const before = (await prisma.article.findUnique({ where: { id: article.id } }))?.content;
      await applyMonetizationBlock(u.id, { articleId: article.id, campaignId: campaign.id, block: 'cta' });
      const versions = await listVersions(u.id, article.id);
      const snap = versions.find((v) => v.label.includes('before-monetize-cta'));
      expect(snap).toBeDefined();
      const res = await restoreVersion(u.id, article.id, snap!.id);
      expect(res.restoredFrom).toBeGreaterThan(0);
      expect((await prisma.article.findUnique({ where: { id: article.id } }))?.content).toBe(before);
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
    }
  }, 60_000);

  it('rejects foreign articles/campaigns and weak matches', async () => {
    const a = await setupUser('c1');
    const b = await setupUser('c2');
    try {
      await expect(
        previewMonetizationBlock(b.u.id, { articleId: a.article.id, campaignId: a.campaign.id, block: 'link' }),
      ).rejects.toMatchObject({ statusCode: 404 });
      await expect(
        previewMonetizationBlock(a.u.id, { articleId: a.article.id, campaignId: b.campaign.id, block: 'link' }),
      ).rejects.toMatchObject({ statusCode: 404 });
      // Unrelated offer vs article → semantic gate (campaign needs a link
      // first so resolution reaches the relevance check).
      const other = await prisma.affiliateCampaign.create({
        data: { userId: a.u.id, name: 'Dog', productName: 'Canine Vacuum Groomer xyz', affiliateUrl: 'https://example.com/dog' },
      });
      await prisma.link.create({
        data: {
          userId: a.u.id, url: 'https://example.com/dog', urlNormalized: 'https://example.com/dog',
          affiliate: true, campaignId: other.id,
        },
      });
      await expect(
        previewMonetizationBlock(a.u.id, { articleId: a.article.id, campaignId: other.id, block: 'link' }),
      ).rejects.toThrow(/not a strong topical match/);
    } finally {
      await prisma.user.delete({ where: { id: a.u.id } });
      await prisma.user.delete({ where: { id: b.u.id } });
    }
  }, 60_000);

  it('builds comparison tables only from owned facts', async () => {
    const { u, campaign, article } = await setupUser('d');
    try {
      const c2 = await prisma.affiliateCampaign.create({
        data: {
          userId: u.id, name: 'Grinder Camp', productName: 'Grinder X', affiliateUrl: 'https://example.com/g',
          network: 'CJ', commission: '5%', targetAudience: 'espresso lovers',
        },
      });
      await expect(
        previewMonetizationBlock(u.id, { articleId: article.id, campaignId: campaign.id, block: 'comparison-table' }),
      ).rejects.toThrow(/at least one additional campaign/);
      const preview = await previewMonetizationBlock(u.id, {
        articleId: article.id, campaignId: campaign.id, block: 'comparison-table', compareCampaignIds: [c2.id],
      });
      expect(preview.markdown).toContain('| Espresso Machine Pro |');
      expect(preview.markdown).toContain('| Grinder X |');
      expect(preview.markdown).toContain('Disclosure:');
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
    }
  }, 60_000);
});
