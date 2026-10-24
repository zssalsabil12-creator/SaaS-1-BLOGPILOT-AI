/**
 * Article monetization analysis — one composed call (Phase 5).
 *
 * Deterministic throughout: matching → health → placements → CTA →
 * density → revenue context. AI layers (explanations, wording) sit ON TOP
 * via the prompt registry and never alter scores, money, or positions.
 */

import prisma from '@/lib/prisma';
import { scoreCandidate, type ArticleSignals, type ScoredMatch } from './matching';
import { scoreMonetizationOpportunity } from './scoring';
import { diagnoseMonetizationHealth, type MonetizationHealth } from './health';
import {
  parseSections,
  suggestPlacements,
  checkDensity,
  recommendCta,
  detectCtaStrength,
  ctaMatchesIntent,
  affiliateLinkCount,
  type PlacementSuggestion,
} from './placements';
import { resolveEpc, estimateRevenueCents, formatCents } from './money';
import { trackedUrlFor } from '@/lib/affiliate';
import { commercialIntentForKeyword } from '@/lib/growth/revenue-scoring';

export interface ArticleMonetizationAnalysis {
  articleId: string;
  title: string;
  intent: string;
  health: MonetizationHealth;
  matches: Array<ScoredMatch & { placementPreview: PlacementSuggestion[]; cta: { anchor: string; strength: string; why: string } }>;
  opportunityScore: { score: number; confidence: string; factors: Array<{ name: string; value: number; max: number }> };
  cta: { anchor: string; strength: string; why: string; currentStrength: string; matches: boolean };
  density: ReturnType<typeof checkDensity>;
  sections: Array<{ title: string; kind: string }>;
  clicks30d: number;
  verifiedRevenueCents: number;
  estimatedUpside: string | null;
  estimatedUpsideBasis: string;
  limitedData: boolean;
}

function commercialScore(intent: string, keyword: string | null): number {
  if (intent === 'transactional') return 90;
  if (intent === 'commercial') return 80;
  if (keyword) return commercialIntentForKeyword(keyword).score;
  return 25;
}

export async function analyzeArticleMonetization(
  userId: string,
  articleId: string,
  localeCountry = 'US',
): Promise<ArticleMonetizationAnalysis | null> {
  const article = await prisma.article.findFirst({
    where: { id: articleId, userId },
    select: {
      id: true, title: true, targetKeyword: true, intent: true, content: true,
      language: true, seoScore: true, slug: true, publishedUrl: true, siteId: true,
    },
  });
  if (!article) return null;

  const site = article.siteId
    ? await prisma.connectedSite.findFirst({ where: { id: article.siteId, userId }, select: { url: true } })
    : null;
  const norm = (u: string) => u.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const articleUrls = new Set<string>();
  if (article.publishedUrl) articleUrls.add(norm(article.publishedUrl));
  if (site && article.slug) articleUrls.add(norm(`${site.url}/${article.slug}`.replace(/([^:])\/+/g, '$1/')));

  const [campaigns, links, clicks, verified, gsc] = await Promise.all([
    prisma.affiliateCampaign.findMany({
      where: { userId, isActive: true },
      select: {
        id: true, name: true, productName: true, affiliateUrl: true, network: true,
        commission: true, country: true, targetAudience: true, epcOverride: true, epcCurrency: true,
      },
      take: 50,
    }),
    prisma.link.findMany({
      where: { userId, affiliate: true, active: true },
      select: { id: true, url: true, targetKeyword: true, anchorText: true, campaignId: true, safetyStatus: true },
      take: 200,
    }),
    prisma.affiliateClick.findMany({
      where: { userId, articleId, createdAt: { gte: new Date(Date.now() - 30 * 86_400_000) } },
      select: { campaignId: true },
    }),
    prisma.revenueEvent.findMany({
      where: { userId, articleId },
      select: { amountCents: true, currency: true },
    }),
    // Page-level GSC rows matched to THIS article's URL only (never site-wide).
    prisma.gscSnapshot.findMany({
      where: { userId, dimension: 'page', windowDays: 1, createdAt: { gte: new Date(Date.now() - 30 * 86_400_000) } },
      select: { key: true, impressions: true },
      take: 5000,
    }),
  ]);

  const signals: ArticleSignals = {
    title: article.title,
    targetKeyword: article.targetKeyword,
    intent: article.intent,
    contentHead: (article.content ?? '').slice(0, 4000),
  };

  // Deterministic pre-filter: score every campaign + unlinked offer.
  const scored: ScoredMatch[] = [];
  for (const c of campaigns) {
    const m = scoreCandidate(signals, {
      campaignId: c.id,
      linkId: null,
      productName: c.productName,
      campaignName: c.name,
      network: c.network,
      country: c.country,
      targetAudience: c.targetAudience,
    }, localeCountry);
    if (m) scored.push(m);
  }
  for (const l of links.filter((x) => !x.campaignId).slice(0, 20)) {
    const m = scoreCandidate(signals, {
      campaignId: null,
      linkId: l.id,
      productName: l.targetKeyword || l.anchorText || 'Related offer',
      campaignName: null,
      network: null,
      country: null,
      targetAudience: null,
    }, localeCountry);
    if (m) scored.push(m);
  }
  scored.sort((a, b) => b.relevance - a.relevance);
  const top = scored.slice(0, 5);

  const content = article.content ?? '';
  const density = checkDensity(content);
  const sections = parseSections(content);
  const hasDecisionSection = sections.some((s) => s.kind === 'comparison' || s.kind === 'verdict' || s.kind === 'review' || s.kind === 'pricing');
  const paras = content.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const closing = paras.slice(-2).join(' ');
  const currentStrength = detectCtaStrength(closing);
  const cta = recommendCta(article.intent, top[0]?.productName ?? article.targetKeyword ?? 'our top pick');
  const ctaOk = ctaMatchesIntent(article.intent, currentStrength);
  const unsafeLinks = links.filter((l) => l.safetyStatus === 'UNSAFE').length;

  const clicks30d = clicks.length;
  const verifiedCents = verified.reduce((s, v) => s + v.amountCents, 0);
  const ownPageImpressions = gsc.filter((r) => articleUrls.has(norm(r.key)));
  const gscImpressions = ownPageImpressions.length > 0 ? ownPageImpressions.reduce((s, r) => s + r.impressions, 0) : null;
  const limitedData = gscImpressions === null && clicks30d === 0 && verifiedCents === 0;

  const health = diagnoseMonetizationHealth({
    intent: article.intent,
    hasOffer: top.length > 0,
    bestRelevance: top[0]?.relevance ?? 0,
    offerCountryKnown: top.length > 0 && top[0].compat.status === 'match',
    offerCountryMismatch: false, // mismatches are rejected at match time, never surfaced
    decisionSectionExists: hasDecisionSection,
    ctaPresent: currentStrength !== 'none',
    ctaMatchesIntent: ctaOk,
    affiliateLinkCount: density.totalAffiliateLinks,
    densityFlags: density.flags,
    unsafeLinks,
    clicks30d,
    verifiedRevenueCents: verifiedCents,
    gscImpressions28d: gscImpressions,
  });

  // Revenue context: calibrated campaign EPC when the top match has one.
  const topCampaign = top.length > 0 && top[0].campaignId
    ? campaigns.find((c) => c.id === top[0].campaignId)
    : undefined;
  const epc = resolveEpc(topCampaign?.epcOverride ?? null, topCampaign?.epcCurrency ?? null);
  const commercial = commercialScore(article.intent, article.targetKeyword);
  const trafficPotential = gscImpressions !== null ? Math.min(100, Math.round((Math.log10(gscImpressions + 1) / 5) * 100)) : 20;
  const est = clicks30d > 0
    ? estimateRevenueCents(clicks30d, epc, commercial >= 60 ? 1 : 0.5)
    : estimateRevenueCents(Math.max(10, Math.round((gscImpressions ?? 0) / 100)), epc, 0.3);
  const estimatedUpside = est
    ? `${formatCents(est.lowCents, epc.kind === 'user-calibrated' ? epc.currency : 'USD')}–${formatCents(est.highCents, epc.kind === 'user-calibrated' ? epc.currency : 'USD')} (estimate)`
    : null;

  const opportunityScore = scoreMonetizationOpportunity({
    relevance: top[0]?.relevance ?? 0,
    commercialIntent: commercial,
    trafficPotential,
    offerAvailability: top.length > 0 ? (top[0].compat.status === 'match' ? 90 : 70) : 0,
    historicalClicks: clicks30d > 0 ? Math.min(100, Math.round((Math.log10(clicks30d + 1) / 2) * 100)) : 0,
    conversionEvidence: verifiedCents > 0 ? 90 : clicks30d > 0 ? 40 : 0,
    placementQuality: hasDecisionSection ? 80 : density.totalAffiliateLinks > 0 ? 50 : 20,
    limitedData,
  });

  const matches = top.map((m) => {
    const campaign = m.campaignId ? campaigns.find((c) => c.id === m.campaignId) : undefined;
    const trackedId = campaign
      ? links.find((l) => l.campaignId === campaign.id)?.id ?? null
      : m.linkId;
    // Absolute tracked hop, resolved server-side (never trust client URLs).
    const trackedUrl = trackedId ? trackedUrlFor(trackedId) : (campaign?.affiliateUrl ?? '');
    return {
      ...m,
      placementPreview: suggestPlacements(content, m.productName, article.intent, trackedUrl),
      cta: recommendCta(article.intent, m.productName),
    };
  });

  return {
    articleId: article.id,
    title: article.title,
    intent: article.intent,
    health,
    matches,
    opportunityScore: { ...opportunityScore, confidence: opportunityScore.confidence },
    cta: { ...cta, currentStrength, matches: ctaOk },
    density,
    sections: sections.map((s) => ({ title: s.title, kind: s.kind })),
    clicks30d,
    verifiedRevenueCents: verifiedCents,
    estimatedUpside,
    estimatedUpsideBasis: epc.kind === 'user-calibrated'
      ? `User-calibrated EPC $${epc.epc.toFixed(2)} (${epc.currency}) × real clicks. Labeled estimate.`
      : 'Generic $0.40–$1.60 EPC band × real clicks. Calibrate EPC on the campaign for tighter ranges.',
    limitedData,
  };
}
