/**
 * Competitive gap engine (Phase 7, Source 8 of the detector).
 *
 * Compares STORED competitor evidence against the user's REAL data:
 *   Competitor SERP Evidence + User GSC History = Competitive Gap
 *
 * Gap types (only emitted with actual evidence):
 *  KEYWORD_GAP      competitor ranks top-10, user has no GSC presence
 *  POSITION_GAP     both rank, competitor materially ahead (+movement notes)
 *  TRAFFIC_GAP      user has real impressions but a materially worse position
 *  CTR_GAP          user impressions strong, CTR underperforms at its position
 *  CONTENT_GAP      structural diffs vs the user's matched article
 *  COMMERCIAL_GAP   competitor commercially strong, user page commercially weak
 *  MONETIZATION_GAP competitor monetizes where the user has demand but no offer
 *
 * AI visibility gaps are intentionally NOT emitted here: they are covered by
 * the existing ai-visibility source from first-party signals (no AI-answer
 * scraping exists in this product).
 */

import prisma from '@/lib/prisma';
import { expectedCtr } from '@/lib/opportunities';
import { scoreCandidate } from '@/lib/monetization/matching';
import { checkDensity } from '@/lib/monetization/placements';
import type { GrowthOpportunity } from '@/lib/growth/types';

export const COMPETITOR_THRESHOLDS = {
  /** A 3+ place gap typically spans snippet/page-boundary visibility. */
  POSITION_GAP_MIN: 3,
  /** Same scale for observed competitor movement (avoids alert noise). */
  MOVEMENT_MIN: 3,
  /** Below this, impression shares are noise, not opportunity. */
  MIN_IMPRESSIONS: 100,
  /** CTR volume floor for snippet judgments. */
  CTR_MIN_IMPRESSIONS: 300,
  /** Under half of position-expected CTR = snippet problem (matches Source 5). */
  CTR_UNDERPERFORM: 0.5,
  /** Demand level that justifies monetization work. */
  HIGH_IMPRESSIONS: 500,
  /** SERP churn makes older evidence possibly stale (flagged, not dropped). */
  STALE_DAYS: 14,
  MAX_ITEMS: 12,
} as const;

export type CompetitorGapType =
  | 'KEYWORD_GAP'
  | 'POSITION_GAP'
  | 'TRAFFIC_GAP'
  | 'CTR_GAP'
  | 'CONTENT_GAP'
  | 'COMMERCIAL_GAP'
  | 'MONETIZATION_GAP';

export interface GapInsight {
  competitorId: string;
  domain: string;
  keyword: string;
  competitorUrl: string | null;
  position: number | null;
  title: string | null;
  headings: string[];
  wordCount: number | null;
  hasFaq: boolean;
  hasTable: boolean;
  hasComparison: boolean;
  hasPricing: boolean;
  hasCta: boolean;
  commercialIntent: string | null;
  capturedAt: Date;
  previousPosition: number | null;
  previousCapturedAt: Date | null;
}

export interface GapUserQuery {
  position: number;
  clicks: number;
  impressions: number;
  ctr: number;
}

export interface GapUserArticle {
  id: string;
  title: string;
  intent: string;
  content: string;
}

export interface GapCampaign {
  id: string;
  productName: string;
  campaignName: string | null;
  network: string | null;
  country: string | null;
  targetAudience: string | null;
}

const COMPARISON_RE = /\b(vs\.?|versus|comparison|compared?|alternatives?|head-to-head)\b/i;
const FAQ_RE = /faq|frequently asked|common questions/i;

function articleSignals(content: string): { wordCount: number; hasFaq: boolean; hasComparison: boolean; hasTable: boolean; hasOffer: boolean } {
  const text = content || '';
  return {
    wordCount: text ? text.split(/\s+/).filter(Boolean).length : 0,
    hasFaq: FAQ_RE.test(text),
    hasComparison: COMPARISON_RE.test(text),
    hasTable: /\|.+\|/.test(text),
    hasOffer: checkDensity(text).totalAffiliateLinks > 0,
  };
}

function isStale(capturedAt: Date, now: number): boolean {
  return now - capturedAt.getTime() > COMPETITOR_THRESHOLDS.STALE_DAYS * 86_400_000;
}

function commercialStrong(insight: GapInsight): boolean {
  return insight.commercialIntent === 'high' ||
    [insight.hasComparison, insight.hasPricing, insight.hasCta].filter(Boolean).length >= 2;
}

function fmtPos(p: number): string {
  return `#${Number.isInteger(p) ? p : p.toFixed(1)}`;
}

export function buildGapsFromData(input: {
  insights: GapInsight[];
  userQueries: Map<string, GapUserQuery>;
  userArticles: Map<string, GapUserArticle>;
  campaigns: GapCampaign[];
  now?: number;
}): GrowthOpportunity[] {
  const now = input.now ?? Date.now();
  const T = COMPETITOR_THRESHOLDS;
  const items: GrowthOpportunity[] = [];

  for (const ins of input.insights) {
    if (ins.position === null) continue; // absent from SERP results: no rank claim possible
    const key = ins.keyword.toLowerCase();
    const user = input.userQueries.get(key) ?? input.userQueries.get(ins.keyword);
    const article = input.userArticles.get(key) ?? input.userArticles.get(ins.keyword);
    const stale = isStale(ins.capturedAt, now);
    const confidence = (stale ? 'low' : 'high') as 'low' | 'high' | 'medium';
    const staleNote = stale ? ' Data may be stale (observed over 14 days ago).' : '';
    const baseEvidence: Record<string, string | number | null> = {
      competitor: ins.domain,
      keyword: ins.keyword,
      competitorPosition: ins.position,
      userPosition: user ? Math.round(user.position * 10) / 10 : null,
      competitorUrl: ins.competitorUrl,
      capturedAt: ins.capturedAt.toISOString().slice(0, 10),
      source: 'SERP provider + GSC',
    };
    if (stale) baseEvidence['stale'] = 'yes';

    const movement =
      ins.previousPosition !== null && ins.previousPosition - ins.position >= T.MOVEMENT_MIN
        ? ` Observed change: competitor moved ${fmtPos(ins.previousPosition)} → ${fmtPos(ins.position)}.`
        : '';
    const userLostWhileCompetitorGained =
      movement !== '' &&
      user !== undefined &&
      ins.previousPosition !== null &&
      user.position > ins.previousPosition;

    // ── KEYWORD_GAP: competitor ranks, user has no GSC presence ──
    if (!user && ins.position <= 10) {
      items.push({
        id: `compgap:kw:${ins.competitorId}:${key}`,
        title: `“${ins.keyword}” — ${ins.domain} ranks ${fmtPos(ins.position)}, you don't`,
        category: 'competitor',
        priority: 'medium',
        impact: ins.commercialIntent === 'high' ? 62 : 52,
        confidence: stale ? 'low' : 'medium',
        effort: 'medium',
        explanation: `${ins.domain} holds ${fmtPos(ins.position)} for “${ins.keyword}” with no corresponding search presence on your site.${movement}${staleNote}`,
        supportingData: { ...baseEvidence, gapType: 'KEYWORD_GAP' },
        recommendedAction: `Create a targeted article for “${ins.keyword}”.`,
        actionType: 'generate',
        actionLabel: 'Create article',
        targetId: null,
        targetKind: 'keyword',
        factors: [
          { name: 'Competitor top-10 presence', value: 25, max: 40 },
          { name: 'Commercial intent', value: ins.commercialIntent === 'high' ? 20 : 10, max: 30 },
          { name: 'Evidence strength', value: stale ? 8 : 18, max: 30 },
        ],
        isEstimate: false,
        source: 'competitor-intelligence',
      });
      continue;
    }
    if (!user) continue;

    const gap = user.position - ins.position;

    // ── POSITION_GAP (+ movement notes) ──
    if (gap >= T.POSITION_GAP_MIN) {
      const lost = userLostWhileCompetitorGained ? ' Your page lost ground while the competitor improved — treat as observed change, not proven cause.' : '';
      items.push({
        id: `compgap:pos:${ins.competitorId}:${key}`,
        title: `Outranked ${fmtPos(user.position)} → ${fmtPos(ins.position)} on “${ins.keyword}”`,
        category: 'competitor',
        priority: 'medium',
        impact: Math.min(88, 55 + Math.round(gap * 2) + (user.impressions >= T.HIGH_IMPRESSIONS ? 10 : 0)),
        confidence,
        effort: 'medium',
        explanation: `${ins.domain} ranks ${fmtPos(ins.position)} while your page sits at ${fmtPos(user.position)} (${user.impressions.toLocaleString()} impressions).${movement}${lost}${staleNote}`,
        supportingData: {
          ...baseEvidence,
          gapType: 'POSITION_GAP',
          positionGap: Math.round(gap * 10) / 10,
          userImpressions: user.impressions,
          movement: movement ? 'competitor-gained' : 'none',
        },
        recommendedAction: article ? `Refresh “${article.title}” to close the structural gap.` : `Create a page targeting “${ins.keyword}”.`,
        actionType: article ? 'refresh' : 'generate',
        actionLabel: article ? 'Refresh page' : 'Create article',
        targetId: article ? article.id : null,
        targetKind: article ? 'article' : 'keyword',
        factors: [
          { name: 'Position gap', value: Math.min(35, 15 + gap * 3), max: 40 },
          { name: 'Existing impressions', value: Math.min(30, Math.round(user.impressions / 200)), max: 35 },
          { name: 'Evidence strength', value: stale ? 8 : 20, max: 25 },
        ],
        isEstimate: false,
        source: 'competitor-intelligence',
      });
    }

    // ── TRAFFIC_GAP: real demand, materially worse position ──
    if (user.impressions >= T.HIGH_IMPRESSIONS && gap >= T.POSITION_GAP_MIN) {
      items.push({
        id: `compgap:traf:${ins.competitorId}:${key}`,
        title: `${user.impressions.toLocaleString()} impressions stuck at ${fmtPos(user.position)} — competitor at ${fmtPos(ins.position)}`,
        category: 'competitor',
        priority: 'medium',
        impact: 70,
        confidence,
        effort: 'medium',
        explanation: `“${ins.keyword}” already earns ${user.impressions.toLocaleString()} impressions on your site, but ${ins.domain} converts that demand at ${fmtPos(ins.position)} while you sit at ${fmtPos(user.position)}.${staleNote}`,
        supportingData: { ...baseEvidence, gapType: 'TRAFFIC_GAP', userImpressions: user.impressions },
        recommendedAction: article ? `Strengthen “${article.title}” (intent match + snippet) to convert existing demand.` : `Publish for “${ins.keyword}” — demand is proven.`,
        actionType: article ? 'optimize' : 'generate',
        actionLabel: article ? 'Optimize page' : 'Create article',
        targetId: article ? article.id : null,
        targetKind: article ? 'article' : 'keyword',
        factors: [
          { name: 'Proven demand', value: 30, max: 40 },
          { name: 'Position gap', value: 20, max: 35 },
          { name: 'Evidence strength', value: stale ? 8 : 20, max: 25 },
        ],
        isEstimate: false,
        source: 'competitor-intelligence',
      });
    }

    // ── CTR_GAP: demand + visibility, weak snippet ──
    if (user.impressions >= T.CTR_MIN_IMPRESSIONS && user.ctr < expectedCtr(user.position) * T.CTR_UNDERPERFORM) {
      items.push({
        id: `compgap:ctr:${ins.competitorId}:${key}`,
        title: `Snippet losing to ${ins.domain} on “${ins.keyword}”`,
        category: 'competitor',
        priority: 'medium',
        impact: 58,
        confidence,
        effort: 'low',
        explanation: `${user.impressions.toLocaleString()} impressions at ${(user.ctr * 100).toFixed(1)}% CTR — under half of what ${fmtPos(user.position)} typically earns — while ${ins.domain} holds ${fmtPos(ins.position)}.${staleNote}`,
        supportingData: { ...baseEvidence, gapType: 'CTR_GAP', userCtr: Math.round(user.ctr * 10000) / 100 },
        recommendedAction: 'Rewrite the title and meta to beat the competitor snippet.',
        actionType: 'optimize',
        actionLabel: 'Fix snippet',
        targetId: article ? article.id : null,
        targetKind: article ? 'article' : 'keyword',
        factors: [
          { name: 'CTR shortfall', value: 25, max: 40 },
          { name: 'Impression base', value: 20, max: 35 },
          { name: 'Effort (snippet-only)', value: 18, max: 25 },
        ],
        isEstimate: false,
        source: 'competitor-intelligence',
      });
    }

    // ── Structural + commercial comparison (needs our article) ──
    if (article && (gap >= 0 || !user)) {
      const mine = articleSignals(article.content);
      const missing: string[] = [];
      if (ins.hasFaq && !mine.hasFaq) missing.push('FAQ section');
      if (ins.hasComparison && !mine.hasComparison) missing.push('comparison section');
      if (ins.hasTable && !mine.hasTable) missing.push('comparison/data table');
      if ((ins.wordCount ?? 0) > 0 && mine.wordCount > 0 && (ins.wordCount as number) > mine.wordCount * 1.8) {
        missing.push(`depth (${mine.wordCount.toLocaleString()} vs ~${(ins.wordCount as number).toLocaleString()} words)`);
      }

      // ── CONTENT_GAP ──
      if (missing.length > 0 && gap >= 0) {
        items.push({
          id: `compgap:content:${ins.competitorId}:${article.id}`,
          title: `“${article.title.slice(0, 50)}” missing ${missing.length} structure element${missing.length > 1 ? 's' : ''} vs ${ins.domain}`,
          category: 'competitor',
          priority: 'medium',
          impact: 55 + Math.min(20, missing.length * 5),
          confidence,
          effort: 'medium',
          explanation: `Competitor includes ${missing.join('; ')}; your page does not — while ranking ${gap > 0 ? `${fmtPos(user.position)} vs their ${fmtPos(ins.position)}` : 'behind them'}.${staleNote}`,
          supportingData: { ...baseEvidence, gapType: 'CONTENT_GAP', missing: missing.join(' | '), articleId: article.id },
          recommendedAction: `Add the missing ${missing.length > 1 ? 'sections' : 'section'} to “${article.title}”.`,
          actionType: 'refresh',
          actionLabel: 'Close content gap',
          targetId: article.id,
          targetKind: 'article',
          factors: [
            { name: 'Structural shortfall', value: 25, max: 40 },
            { name: 'Ranking context', value: gap >= T.POSITION_GAP_MIN ? 25 : 12, max: 35 },
            { name: 'Evidence strength', value: stale ? 8 : 18, max: 25 },
          ],
          isEstimate: false,
          source: 'competitor-intelligence',
        });
      }

      // ── COMMERCIAL_GAP + MONETIZATION_GAP ──
      const commercial = commercialStrong(ins);
      const mineCommercial = article.intent === 'commercial' || article.intent === 'transactional';
      if (commercial && mineCommercial) {
        const weakStructure = !mine.hasComparison && !mine.hasTable;
        let matchedOffer: string | null = null;
        for (const c of input.campaigns) {
          const m = scoreCandidate(
            { title: article.title, targetKeyword: null, intent: article.intent, contentHead: article.content.slice(0, 4000) },
            { campaignId: c.id, linkId: null, productName: c.productName, campaignName: c.campaignName, network: c.network, country: c.country, targetAudience: c.targetAudience },
            'US',
          );
          if (m) {
            matchedOffer = c.productName;
            break;
          }
        }
        if (!mine.hasOffer && user.impressions >= T.HIGH_IMPRESSIONS && matchedOffer) {
          items.push({
            id: `compgap:monetize:${ins.competitorId}:${article.id}`,
            title: `${ins.domain} monetizes “${ins.keyword}” — you have demand but no offer`,
            category: 'monetization',
            priority: 'medium',
            impact: 72,
            confidence,
            effort: 'medium',
            explanation: `Competitor page is commercially strong (${ins.commercialIntent ?? 'comparison + pricing signals'}) on a query giving you ${user.impressions.toLocaleString()} impressions, and “${matchedOffer}” fits your article — but no affiliate offer is placed.${staleNote}`,
            supportingData: { ...baseEvidence, gapType: 'MONETIZATION_GAP', articleId: article.id, matchedOffer, userImpressions: user.impressions },
            recommendedAction: `Place “${matchedOffer}” with a comparison CTA.`,
            actionType: 'add-affiliate',
            actionLabel: 'Monetize gap',
            targetId: article.id,
            targetKind: 'article',
            factors: [
              { name: 'Proven demand', value: 28, max: 35 },
              { name: 'Competitor monetizes', value: 22, max: 35 },
              { name: 'Match available', value: 15, max: 30 },
            ],
            isEstimate: false,
            source: 'competitor-intelligence',
          });
        } else if (weakStructure) {
          items.push({
            id: `compgap:comm:${ins.competitorId}:${article.id}`,
            title: `Commercially outgunned on “${ins.keyword}” by ${ins.domain}`,
            category: 'competitor',
            priority: 'medium',
            impact: 60,
            confidence,
            effort: 'medium',
            explanation: `Competitor page carries ${ins.hasComparison ? 'comparison' : ''}${ins.hasComparison && ins.hasPricing ? ' + ' : ''}${ins.hasPricing ? 'pricing' : ''} content; your commercial page has neither comparison nor table structure.${staleNote}`,
            supportingData: { ...baseEvidence, gapType: 'COMMERCIAL_GAP', articleId: article.id },
            recommendedAction: `Add a comparison section${matchedOffer ? ` featuring “${matchedOffer}”` : ''} to “${article.title}”.`,
            actionType: 'refresh',
            actionLabel: 'Close commercial gap',
            targetId: article.id,
            targetKind: 'article',
            factors: [
              { name: 'Commercial shortfall', value: 25, max: 40 },
              { name: 'Buyer intent', value: 20, max: 35 },
              { name: 'Evidence strength', value: stale ? 8 : 18, max: 25 },
            ],
            isEstimate: false,
            source: 'competitor-intelligence',
          });
        }
      }
    }
  }

  items.sort((a, b) => b.impact - a.impact);
  return items.slice(0, COMPETITOR_THRESHOLDS.MAX_ITEMS);
}

// ── DB loader: Source 8 of the detector ─────────────────────────────────────

export async function buildCompetitorGaps(
  userId: string,
  siteId: string | null,
): Promise<{ items: GrowthOpportunity[]; available: boolean }> {
  const competitors = await prisma.competitor.findMany({
    where: { userId, enabled: true, ...(siteId ? { OR: [{ siteId }, { siteId: null }] } : {}) },
    select: { id: true, domain: true, siteId: true },
    take: 20,
  });
  if (competitors.length === 0) return { items: [], available: false };

  const compIds = competitors.map((c) => c.id);
  const [insights, snapshots, articles, campaigns] = await Promise.all([
    prisma.competitorInsight.findMany({
      where: { userId, competitorId: { in: compIds }, ...(siteId ? { OR: [{ siteId }, { siteId: null }] } : {}) },
      take: 200,
    }),
    prisma.gscSnapshot.findMany({
      where: { userId, ...(siteId ? { siteId } : {}), dimension: 'query' },
      select: { key: true, clicks: true, impressions: true, ctr: true, position: true, date: true },
      orderBy: { date: 'desc' },
      take: 5000,
    }),
    prisma.article.findMany({
      where: { userId, ...(siteId ? { siteId } : {}) },
      select: { id: true, title: true, targetKeyword: true, intent: true, content: true },
      take: 200,
    }),
    prisma.affiliateCampaign.findMany({
      where: { userId, isActive: true },
      select: { id: true, productName: true, name: true, network: true, country: true, targetAudience: true },
      take: 50,
    }),
  ]);
  if (insights.length === 0) return { items: [], available: false };

  // Aggregate recent GSC query rows per keyword (impression-weighted position).
  const cutoff = Date.now() - 30 * 86_400_000;
  const agg = new Map<string, { clicks: number; impressions: number; wpos: number }>();
  for (const r of snapshots) {
    if (r.date.getTime() < cutoff) continue;
    const k = r.key.trim().toLowerCase();
    const a = agg.get(k) ?? { clicks: 0, impressions: 0, wpos: 0 };
    a.clicks += r.clicks;
    a.impressions += r.impressions;
    a.wpos += r.position * r.impressions;
    agg.set(k, a);
  }
  const userQueries = new Map<string, { position: number; clicks: number; impressions: number; ctr: number }>();
  for (const [k, a] of agg) {
    if (a.impressions <= 0) continue;
    userQueries.set(k, {
      position: a.wpos / a.impressions,
      clicks: a.clicks,
      impressions: a.impressions,
      ctr: a.clicks / a.impressions,
    });
  }

  const userArticles = new Map<string, { id: string; title: string; intent: string; content: string }>();
  for (const a of articles) {
    if (!a.targetKeyword) continue;
    const k = a.targetKeyword.trim().toLowerCase();
    if (k && !userArticles.has(k)) {
      userArticles.set(k, { id: a.id, title: a.title, intent: a.intent, content: a.content ?? '' });
    }
  }

  const domainOf = new Map(competitors.map((c) => [c.id, c.domain]));
  const items = buildGapsFromData({
    insights: insights.map((r) => ({
      competitorId: r.competitorId,
      domain: domainOf.get(r.competitorId) ?? 'competitor',
      keyword: r.keyword,
      competitorUrl: r.competitorUrl,
      position: r.position,
      title: r.title,
      headings: Array.isArray(r.headings) ? (r.headings as string[]) : [],
      wordCount: r.wordCount,
      hasFaq: r.hasFaq,
      hasTable: r.hasTable,
      hasComparison: r.hasComparison,
      hasPricing: r.hasPricing,
      hasCta: r.hasCta,
      commercialIntent: r.commercialIntent,
      capturedAt: r.capturedAt,
      previousPosition: r.previousPosition,
      previousCapturedAt: r.previousCapturedAt,
    })),
    userQueries,
    userArticles,
    campaigns: campaigns.map((c) => ({
      id: c.id,
      productName: c.productName,
      campaignName: c.name,
      network: c.network,
      country: c.country,
      targetAudience: c.targetAudience,
    })),
  });
  return { items, available: true };
}
