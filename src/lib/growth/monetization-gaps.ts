/**
 * Monetization-gap opportunity source (Phase 5, Source 6 of the detector).
 *
 * Controlled vocabulary (no other monetization types may be emitted):
 *  - ADD_AFFILIATE_PRODUCT  high-traffic page / high-intent article, no offer
 *  - UPDATE_AFFILIATE_LINK  tracked link failed the health scan (UNSAFE)
 *  - HIGH_CLICKS_LOW_VALUE  real clicks, weak EPC assumption, no verification
 *  - IMPROVE_CTA            offer present but CTA mismatches intent
 *
 * Everything persists through the existing GrowthOpportunity lifecycle
 * (category 'monetization', source 'monetization-engine'). Keys reuse the
 * same identity scheme as the detector (targetId-first), so equivalent
 * conditions dedupe to one row instead of duplicating.
 */

import prisma from '@/lib/prisma';
import { scoreCandidate } from '@/lib/monetization/matching';
import {
  checkDensity,
  detectCtaStrength,
  ctaMatchesIntent,
} from '@/lib/monetization/placements';
import { matchPageToArticle } from './gsc-history';
import type { GrowthOpportunity } from './types';

export type MonetizationGapType =
  | 'ADD_AFFILIATE_PRODUCT'
  | 'UPDATE_AFFILIATE_LINK'
  | 'HIGH_CLICKS_LOW_VALUE'
  | 'IMPROVE_CTA';

const HIGH_TRAFFIC_IMPRESSIONS = 500; // 28d GSC page impressions
const HIGH_CLICKS_THRESHOLD = 20; // 30d real clicks
const MAX_ITEMS = 10;

export async function buildMonetizationGaps(
  userId: string,
  siteId: string | null,
): Promise<{ items: GrowthOpportunity[]; available: boolean }> {
  const [campaigns, links, articles, sites] = await Promise.all([
    prisma.affiliateCampaign.findMany({
      where: { userId, isActive: true },
      select: { id: true, name: true, productName: true, network: true, country: true, targetAudience: true, epcOverride: true },
      take: 50,
    }),
    prisma.link.findMany({
      where: { userId, affiliate: true },
      select: { id: true, url: true, targetKeyword: true, anchorText: true, campaignId: true, safetyStatus: true, safetyReason: true, active: true },
      take: 200,
    }),
    prisma.article.findMany({
      where: { userId, ...(siteId ? { siteId } : {}) },
      select: { id: true, title: true, targetKeyword: true, intent: true, content: true, slug: true, publishedUrl: true, siteId: true },
      orderBy: { updatedAt: 'desc' },
      take: 150,
    }),
    prisma.connectedSite.findMany({ where: { userId }, select: { id: true, url: true } }),
  ]);

  if (articles.length === 0) return { items: [], available: false };
  const siteUrlById = new Map(sites.map((s) => [s.id, s.url]));
  const items: GrowthOpportunity[] = [];

  const hasOffer = (articleId: string): boolean =>
    checkDensity(articles.find((a) => a.id === articleId)?.content ?? '').totalAffiliateLinks > 0;

  const matchedCampaign = (articleId: string) => {
    const a = articles.find((x) => x.id === articleId);
    if (!a) return null;
    const signals = {
      title: a.title,
      targetKeyword: a.targetKeyword,
      intent: a.intent,
      contentHead: (a.content ?? '').slice(0, 4000),
    };
    for (const c of campaigns) {
      const m = scoreCandidate(signals, {
        campaignId: c.id,
        linkId: null,
        productName: c.productName,
        campaignName: c.name,
        network: c.network,
        country: c.country,
        targetAudience: c.targetAudience,
      }, 'US');
      if (m) return { campaign: c, relevance: m.relevance };
    }
    return null;
  };

  // ── 1. Unsafe tracked links → UPDATE_AFFILIATE_LINK ──
  for (const l of links.filter((x) => x.safetyStatus === 'UNSAFE').slice(0, 5)) {
    const label = l.targetKeyword || l.url.slice(0, 60);
    items.push({
      id: `monlink:${l.id}`,
      title: `Affiliate link needs attention — “${label}”`,
      category: 'monetization',
      priority: 'medium',
      impact: 58,
      confidence: 'high',
      effort: 'low',
      explanation: `This tracked link failed its last health scan${l.safetyReason ? `: ${l.safetyReason}` : ''}. Clicks on it lead nowhere — replace or deactivate it.`,
      supportingData: { target: l.id, gapType: 'UPDATE_AFFILIATE_LINK', safetyReason: l.safetyReason ?? 'Unknown' },
      recommendedAction: 'Replace the destination or deactivate the link.',
      actionType: 'fix',
      actionLabel: 'Fix link',
      targetId: l.id,
      targetKind: 'link',
      factors: [
        { name: 'Real scan failure', value: 30, max: 40 },
        { name: 'Click loss risk', value: 20, max: 35 },
        { name: 'Effort', value: 15, max: 25 },
      ],
      isEstimate: false,
      source: 'monetization-engine',
    });
  }

  // ── 2-4. Per-article gaps (bounded) ──
  const since30d = new Date(Date.now() - 30 * 86_400_000);
  const clicksByArticle = await prisma.affiliateClick.groupBy({
    by: ['articleId'],
    where: { userId, createdAt: { gte: since30d }, articleId: { not: null } },
    _count: { id: true },
  });
  const clicksMap = new Map(clicksByArticle.map((c) => [c.articleId as string, c._count.id]));

  const verifiedByArticle = await prisma.revenueEvent.groupBy({
    by: ['articleId'],
    where: { userId, articleId: { not: null } },
    _sum: { amountCents: true },
  });
  const verifiedMap = new Map(verifiedByArticle.map((v) => [v.articleId as string, v._sum.amountCents ?? 0]));

  // GSC page impressions for traffic gating (article URLs only).
  const cutoff = new Date();
  cutoff.setUTCDate(cutoff.getUTCDate() - 30);
  const pageRows = await prisma.gscSnapshot.findMany({
    where: { userId, dimension: 'page', windowDays: 1, date: { gte: cutoff } },
    select: { key: true, impressions: true },
    take: 20000,
  });
  const impressionsByUrl = new Map<string, number>();
  for (const r of pageRows) {
    impressionsByUrl.set(r.key, (impressionsByUrl.get(r.key) ?? 0) + r.impressions);
  }
  const articleImpressions = new Map<string, number>();
  for (const a of articles) {
    const siteUrl = (a.siteId && siteUrlById.get(a.siteId)) || '';
    const refs = [{ id: a.id, slug: a.slug, publishedUrl: a.publishedUrl }];
    // Direct: does any GSC page URL resolve to this article?
    for (const [url, imp] of impressionsByUrl) {
      if (matchPageToArticle(url, siteUrl, refs) === a.id) {
        articleImpressions.set(a.id, (articleImpressions.get(a.id) ?? 0) + imp);
      }
    }
  }

  for (const a of articles.slice(0, 60)) {
    const commercial = a.intent === 'commercial' || a.intent === 'transactional';
    const placed = hasOffer(a.id);
    const match = matchedCampaign(a.id);
    const imp = articleImpressions.get(a.id) ?? 0;
    const clicks = clicksMap.get(a.id) ?? 0;
    const verified = verifiedMap.get(a.id) ?? 0;

    // HIGH_TRAFFIC_NO_OFFER: real demand, zero monetization path.
    if (!placed && !match && imp >= HIGH_TRAFFIC_IMPRESSIONS) {
      items.push({
        id: `monhi:${a.id}`,
        title: `High-traffic page has no monetization path — “${a.title.slice(0, 55)}”`,
        category: 'monetization',
        priority: 'medium',
        impact: Math.min(88, 60 + Math.round(imp / 500)),
        confidence: 'high',
        effort: 'medium',
        explanation: `${imp.toLocaleString()} real search impressions in 28 days with no affiliate offer placed and no matched campaign. This is uncaptured buyer demand.`,
        supportingData: { target: a.targetKeyword ?? a.title, gapType: 'ADD_AFFILIATE_PRODUCT', impressions28d: imp, articleId: a.id },
        recommendedAction: 'Create or connect a matching campaign, then place a product block.',
        actionType: 'add-affiliate',
        actionLabel: 'Monetize',
        targetId: a.id,
        targetKind: 'article',
        factors: [
          { name: 'Measured demand (GSC 28d)', value: 30, max: 35 },
          { name: 'Zero monetization', value: 25, max: 35 },
          { name: 'Effort', value: 18, max: 30 },
        ],
        isEstimate: false,
        source: 'monetization-engine',
      });
      continue;
    }

    // HIGH_INTENT_NO_OFFER: commercial article, matchable offer exists, nothing placed.
    if (commercial && !placed && match) {
      items.push({
        id: `monintent:${a.id}`,
        title: `Buyer-intent article earns nothing — “${a.title.slice(0, 55)}”`,
        category: 'monetization',
        priority: 'medium',
        impact: 72,
        confidence: 'medium',
        effort: 'medium',
        explanation: `Commercial intent with a ${match.relevance}/100 matched offer (“${match.campaign.productName}”) and no placement. Readers arrive ready to compare and leave without one.`,
        supportingData: { target: a.targetKeyword ?? a.title, gapType: 'ADD_AFFILIATE_PRODUCT', relevance: match.relevance, articleId: a.id, campaignId: match.campaign.id },
        recommendedAction: `Place “${match.campaign.productName}” in the decision section with a comparison CTA.`,
        actionType: 'add-affiliate',
        actionLabel: 'Monetize',
        targetId: a.id,
        targetKind: 'article',
        factors: [
          { name: 'Commercial intent', value: 28, max: 35 },
          { name: 'Match relevance', value: Math.round((match.relevance / 100) * 35), max: 35 },
          { name: 'Effort', value: 18, max: 30 },
        ],
        isEstimate: true,
        source: 'monetization-engine',
      });
      continue;
    }

    // HIGH_CLICKS_LOW_VALUE: real clicks, no verification, generic EPC only.
    if (clicks >= HIGH_CLICKS_THRESHOLD && verified === 0) {
      const calibrated = campaigns.some((c) => c.epcOverride != null);
      if (!calibrated) {
        items.push({
          id: `monclicks:${a.id}`,
          title: `${clicks} clicks, value unverified — “${a.title.slice(0, 55)}”`,
          category: 'monetization',
          priority: 'medium',
          impact: Math.min(75, 50 + clicks),
          confidence: 'medium',
          effort: 'low',
          explanation: `${clicks} real affiliate clicks in 30 days with no verified revenue and no calibrated EPC. Estimates still use the generic band — calibrate EPC or import revenue to know the truth.`,
          supportingData: { target: a.id, gapType: 'HIGH_CLICKS_LOW_VALUE', clicks30d: clicks, articleId: a.id },
          recommendedAction: 'Calibrate campaign EPC from your network dashboard or import revenue CSV.',
          actionType: 'analyze',
          actionLabel: 'Review value',
          targetId: a.id,
          targetKind: 'article',
          factors: [
            { name: 'Real click volume', value: 28, max: 40 },
            { name: 'Valuation gap', value: 22, max: 35 },
            { name: 'Effort', value: 18, max: 25 },
          ],
          isEstimate: true,
          source: 'monetization-engine',
        });
        continue;
      }
    }

    // IMPROVE_CTA: offer placed, but closing CTA mismatches buyer intent.
    if (placed && commercial) {
      const paras = (a.content ?? '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
      const strength = detectCtaStrength(paras.slice(-2).join(' '));
      if (!ctaMatchesIntent(a.intent, strength)) {
        items.push({
          id: `moncta:${a.id}`,
          title: `Weak closing CTA on buyer-intent article — “${a.title.slice(0, 55)}”`,
          category: 'monetization',
          priority: 'medium',
          impact: 48,
          confidence: 'medium',
          effort: 'low',
          explanation: `Strong ${a.intent} intent but the closing reads informational (“${strength}”). Readers reach the decision point with no clear next step.`,
          supportingData: { target: a.id, gapType: 'IMPROVE_CTA', currentCta: strength, articleId: a.id },
          recommendedAction: 'Replace the closing with a comparison or price CTA for the placed offer.',
          actionType: 'optimize',
          actionLabel: 'Fix CTA',
          targetId: a.id,
          targetKind: 'article',
          factors: [
            { name: 'Intent/CTA mismatch', value: 25, max: 45 },
            { name: 'Offer already placed', value: 15, max: 30 },
            { name: 'Effort', value: 18, max: 25 },
          ],
          isEstimate: true,
          source: 'monetization-engine',
        });
      }
    }
  }

  items.sort((x, y) => y.impact - x.impact);
  return { items: items.slice(0, MAX_ITEMS), available: articles.length > 0 };
}
