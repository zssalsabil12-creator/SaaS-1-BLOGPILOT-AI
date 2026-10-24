import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { buildMonetizationGaps } from '@/lib/growth/monetization-gaps';
import { persistDetectionResults } from '@/lib/growth/opportunity-store';

// Phase 5 gap-source tests (real SQLite dev DB, temp users, cascade cleanup).

async function setupUser(tag: string) {
  const u = await prisma.user.create({ data: { email: `p5g-${tag}-${Date.now()}@t.dev`, passwordHash: 'x' } });
  const campaign = await prisma.affiliateCampaign.create({
    data: {
      userId: u.id, name: 'Esp Camp', productName: 'Espresso Machine Pro',
      affiliateUrl: 'https://example.com/aff?e=1', country: 'US',
    },
  });
  return { u, campaign };
}

describe('monetization gaps', () => {
  it('emits HIGH_INTENT_NO_OFFER + UPDATE_LINK + HIGH_CLICKS + IMPROVE_CTA', async () => {
    const { u, campaign } = await setupUser('a');
    try {
      // Commercial article, matchable offer, nothing placed.
      const buyer = await prisma.article.create({
        data: {
          userId: u.id, title: 'Espresso Machine Pro review for home baristas',
          content: 'Intro.\n\n## Overview\n\nSome thoughts on espresso machines.',
          status: 'DRAFT', intent: 'commercial', targetKeyword: 'espresso machine pro review',
        },
      });
      // Unsafe tracked link → UPDATE_AFFILIATE_LINK.
      const bad = await prisma.link.create({
        data: {
          userId: u.id, url: 'https://example.com/dead-offer', urlNormalized: 'https://example.com/dead-offer',
          affiliate: true, safetyStatus: 'UNSAFE', safetyReason: 'HTTP 404', targetKeyword: 'dead offer',
        },
      });
      // Clicked article (25 clicks, no verified revenue, generic EPC).
      const clicked = await prisma.article.create({
        data: {
          userId: u.id, title: 'Unrelated grinding guide', content: 'Grind matters.',
          status: 'PUBLISHED', intent: 'informational',
        },
      });
      const link = await prisma.link.create({
        data: {
          userId: u.id, url: 'https://example.com/grinder', urlNormalized: 'https://example.com/grinder',
          affiliate: true, campaignId: campaign.id,
        },
      });
      await prisma.affiliateClick.createMany({
        data: Array.from({ length: 25 }, () => ({ userId: u.id, linkId: link.id, campaignId: campaign.id, articleId: clicked.id })),
      });
      // Placed offer + weak closing CTA on commercial intent.
      const weak = await prisma.article.create({
        data: {
          userId: u.id, title: 'Espresso Machine Pro buying notes',
          content: `Intro.\n\n## Overview\n\nEspresso Machine Pro compared.\n\nJust some closing thoughts here.`,
          status: 'PUBLISHED', intent: 'commercial', targetKeyword: 'espresso machine notes',
        },
      });
      await prisma.link.create({
        data: {
          userId: u.id, url: 'https://app.test/api/aff/placed1', urlNormalized: 'https://app.test/api/aff/placed1',
          affiliate: true, campaignId: campaign.id,
        },
      });
      // Place the tracked hop inside the weak article so hasOffer is true.
      // Closing paragraphs are deliberately CTA-free so the mismatch fires.
      await prisma.article.update({
        where: { id: weak.id },
        data: { content: `Intro.\n\n## Overview\n\nEspresso Machine Pro unboxed and tested daily (https://app.test/api/aff/placed1).\n\nThat wraps up this week's notes.` },
      });

      const { items, available } = await buildMonetizationGaps(u.id, null);
      expect(available).toBe(true);
      const kinds = new Map(items.map((i) => [i.supportingData['gapType'] as string, i]));
      expect(kinds.has('ADD_AFFILIATE_PRODUCT')).toBe(true);
      expect(kinds.has('UPDATE_AFFILIATE_LINK')).toBe(true);
      expect(kinds.has('HIGH_CLICKS_LOW_VALUE')).toBe(true);
      expect(kinds.has('IMPROVE_CTA')).toBe(true);

      const unsafe = kinds.get('UPDATE_AFFILIATE_LINK');
      expect(unsafe?.targetId).toBe(bad.id);
      expect(unsafe?.targetKind).toBe('link');
      expect(unsafe?.isEstimate).toBe(false);

      const intent = items.find((i) => i.targetId === buyer.id && i.actionType === 'add-affiliate');
      expect(intent).toBeDefined();
      expect(intent?.supportingData['campaignId']).toBe(campaign.id);

      // Persist: dedupe + lifecycle preserved.
      const toDetected = items.map((i) => ({
        id: i.id, title: i.title, category: i.category, priority: i.priority,
        impact: i.impact, confidence: i.confidence, effort: i.effort,
        explanation: i.explanation, supportingData: i.supportingData,
        recommendedAction: i.recommendedAction, actionType: i.actionType,
        actionLabel: i.actionLabel, targetId: i.targetId, targetKind: i.targetKind,
        factors: i.factors, isEstimate: i.isEstimate, source: i.source,
      }));
      const s1 = await persistDetectionResults(u.id, null, toDetected);
      expect(s1.created).toBe(items.length);
      const s2 = await persistDetectionResults(u.id, null, toDetected);
      expect(s2.created).toBe(0);

      const row = await prisma.growthOpportunity.findFirst({ where: { userId: u.id, targetId: bad.id } });
      await prisma.growthOpportunity.update({ where: { id: row!.id }, data: { status: 'COMPLETED', completedAt: new Date() } });
      const s3 = await persistDetectionResults(u.id, null, toDetected);
      expect(s3.created).toBe(0);
      const after = await prisma.growthOpportunity.findFirst({ where: { id: row!.id } });
      expect(after?.status).toBe('COMPLETED');
    } finally {
      await prisma.user.delete({ where: { id: u.id } });
    }
  }, 90_000);
});
