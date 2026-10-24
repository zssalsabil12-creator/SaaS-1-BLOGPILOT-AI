/**
 * Citation opportunity engine (Phase 8, Source 9 of the detector).
 *
 * Compares the user's articles against stored competitor structural
 * evidence (Phase 7 CompetitorInsight — no new competitor model) plus
 * first-party readiness, GSC demand, and verified revenue:
 *   Your Article vs CompetitorInsight → Citation Gap
 *
 * Controlled vocabulary (only emitted with supporting evidence):
 *  STRUCTURE_GAP · EVIDENCE_GAP · FRESHNESS_GAP · ENTITY_GAP ·
 *  TOPIC_GAP · ORIGINAL_DATA_GAP · CITATION_READINESS_GAP
 *
 * Revenue-aware: verified revenue, real GSC demand, and commercial intent
 * raise impact so high-value pages surface first. Every item carries
 * trustLevel READINESS_SIGNAL plus the mandatory limitation — readiness is
 * never presented as observed AI citation.
 */

import prisma from '@/lib/prisma';
import { assessReadiness, type ReadinessAssessment } from './readiness';
import { READINESS_LIMITATION } from './trust';
import { scoreCandidate } from '@/lib/monetization/matching';
import { checkDensity } from '@/lib/monetization/placements';
import type { GrowthOpportunity } from '@/lib/growth/types';

export type CitationGapType =
  | 'STRUCTURE_GAP'
  | 'EVIDENCE_GAP'
  | 'FRESHNESS_GAP'
  | 'ENTITY_GAP'
  | 'TOPIC_GAP'
  | 'ORIGINAL_DATA_GAP'
  | 'CITATION_READINESS_GAP';

export interface CitationCompetitor {
  domain: string;
  keyword: string;
  hasFaq: boolean;
  hasTable: boolean;
  hasComparison: boolean;
  hasPricing: boolean;
  hasCta: boolean;
  wordCount: number | null;
  freshnessYear: number | null;
  capturedAt: Date;
}

export interface CitationArticleInput {
  article: {
    id: string;
    title: string;
    content: string;
    excerpt: string | null;
    updatedAt: Date | null;
    targetKeyword: string | null;
    intent: string;
    siteHost: string | null;
  };
  readiness: ReadinessAssessment;
  competitors: CitationCompetitor[];
  gscImpressions28d: number | null;
  verifiedCents: number;
  hasOffer: boolean;
  commercialMatch: boolean;
}

const MAX_ITEMS_PER_ARTICLE = 3;

/** Factor subscore on a 0–100 scale (stored values are weight-scaled). */
function factorPct(r: ReadinessAssessment, name: string): number {
  const f = r.factors.find((x) => x.name === name);
  if (!f || f.max <= 0) return 0;
  return (f.value / f.max) * 100;
}

function articleYear(updatedAt: Date | null): number | null {
  return updatedAt && !Number.isNaN(updatedAt.getTime()) ? updatedAt.getUTCFullYear() : null;
}

/** Revenue-aware impact: measured money/demand/intent raise priority. */
function revenueBoost(input: CitationArticleInput): number {
  let boost = 0;
  if (input.verifiedCents > 0) boost += 15;
  if ((input.gscImpressions28d ?? 0) >= 1000) boost += 10;
  else if ((input.gscImpressions28d ?? 0) >= 100) boost += 5;
  const commercial = input.article.intent === 'commercial' || input.article.intent === 'transactional';
  if (commercial && input.commercialMatch) boost += 10;
  return Math.min(30, boost);
}

/** Freshness year lives inside evidenceJson (Phase 7 stores it there). */
function evidenceFreshnessYear(evidenceJson: unknown): number | null {
  if (!evidenceJson || typeof evidenceJson !== 'object') return null;
  const y = (evidenceJson as Record<string, unknown>)['freshnessYear'];
  return typeof y === 'number' && Number.isFinite(y) ? y : null;
}

function baseSupportingData(
  input: CitationArticleInput,
  gapType: CitationGapType,
  competitor: CitationCompetitor | null,
): Record<string, string | number | null> {
  return {
    gapType,
    trustLevel: 'READINESS_SIGNAL',
    limitation: 'readiness-only',
    articleId: input.article.id,
    competitor: competitor?.domain ?? null,
    competitorCapturedAt: competitor ? competitor.capturedAt.toISOString().slice(0, 10) : null,
    impressions28d: input.gscImpressions28d,
    verifiedRevenue: input.verifiedCents > 0 ? 'yes' : 'none',
  };
}

export function buildCitationGapsFromData(inputs: CitationArticleInput[]): GrowthOpportunity[] {
  const items: GrowthOpportunity[] = [];

  for (const input of inputs) {
    const { article, readiness, competitors } = input;
    const perArticle: GrowthOpportunity[] = [];
    const boost = revenueBoost(input);
    const title = `“${article.title.slice(0, 55)}”`;

    const push = (item: GrowthOpportunity) => {
      perArticle.push(item);
    };

    // ── CITATION_READINESS_GAP (umbrella, only when clearly weak) ──
    if (readiness.score < 55) {
      const strongerRivals = competitors.filter(
        (c) => (c.hasFaq ? 1 : 0) + (c.hasTable ? 1 : 0) + (c.hasComparison ? 1 : 0) >= 2,
      );
      push({
        id: `citegap:readiness:${article.id}`,
        title: `Improve citation readiness — ${title}`,
        category: 'ai-visibility',
        priority: 'medium',
        impact: Math.min(92, 58 + boost),
        confidence: readiness.confidence === 'low' ? 'low' : strongerRivals.length > 0 ? 'high' : 'medium',
        effort: 'medium',
        explanation:
          `Readiness ${readiness.score}/100. ` +
          (strongerRivals.length > 0
            ? `${strongerRivals.map((c) => c.domain).slice(0, 3).join(', ')} show stronger citation-ready structure for this topic.`
            : 'No competitor evidence to compare against — assessed from your content alone.'),
        supportingData: {
          ...baseSupportingData(input, 'CITATION_READINESS_GAP', strongerRivals[0] ?? null),
          readinessScore: readiness.score,
          rivalDomains: strongerRivals.map((c) => c.domain).slice(0, 3).join(', ') || null,
        },
        recommendedAction: 'Work through the specific gaps below, starting with structure and evidence.',
        actionType: 'optimize',
        actionLabel: 'Improve readiness',
        targetId: article.id,
        targetKind: 'article',
        factors: [
          { name: 'Readiness shortfall', value: Math.min(40, 100 - readiness.score > 45 ? 35 : 25), max: 40 },
          { name: 'Revenue/demand weight', value: Math.min(35, boost + 10), max: 35 },
          { name: 'Evidence strength', value: strongerRivals.length > 0 ? 20 : 12, max: 25 },
        ],
        isEstimate: true,
        source: 'ai-visibility',
      });
    }

    // ── STRUCTURE_GAP ──
    if (factorPct(readiness, 'Structure') < 50) {
      const withFaq = competitors.filter((c) => c.hasFaq);
      const withComparison = competitors.filter((c) => c.hasComparison);
      const withTable = competitors.filter((c) => c.hasTable);
      const missing: string[] = [];
      if (withFaq.length > 0 && !/faq|frequently asked/i.test(article.content)) missing.push('FAQ section');
      if (withComparison.length > 0 && !/\b(vs\.?|versus|comparison|compared?|alternative)\b/i.test(article.content)) missing.push('comparison section');
      if (withTable.length > 0 && !/\|.+\|/.test(article.content)) missing.push('comparison/data table');
      const rival = withFaq[0] ?? withComparison[0] ?? withTable[0] ?? competitors[0] ?? null;
      push({
        id: `citegap:structure:${article.id}`,
        title: missing.length > 0
          ? `Add ${missing.join(' + ')} — ${title}`
          : `Strengthen article structure — ${title}`,
        category: 'ai-visibility',
        priority: 'medium',
        impact: Math.min(88, 52 + boost + (missing.length > 0 ? 8 : 0)),
        confidence: missing.length > 0 ? 'high' : readiness.confidence === 'low' ? 'low' : 'medium',
        effort: missing.length > 1 ? 'medium' : 'low',
        explanation: missing.length > 0
          ? `Competitor page${withFaq.length + withComparison.length + withTable.length > 1 ? 's' : ''} include${missing.length > 0 && withFaq.length + withComparison.length + withTable.length === 1 ? 's' : ''} ${missing.join(', ')}; your page does not.`
          : 'Heading structure is thin — AI answers quote headed chunks, and there are few to quote.',
        supportingData: {
          ...baseSupportingData(input, 'STRUCTURE_GAP', rival),
          missing: missing.join(' | ') || null,
        },
        recommendedAction: missing.length > 0
          ? `Add a ${missing[0].toLowerCase()} with direct 40–60 word answers.`
          : 'Break content into H2/H3 sections with direct answers under each.',
        actionType: 'optimize',
        actionLabel: 'Fix structure',
        targetId: article.id,
        targetKind: 'article',
        factors: [
          { name: 'Structural shortfall', value: 28, max: 40 },
          { name: 'Revenue/demand weight', value: Math.min(35, boost + 10), max: 35 },
          { name: 'Evidence strength', value: missing.length > 0 ? 20 : 12, max: 25 },
        ],
        isEstimate: true,
        source: 'ai-visibility',
      });
    }

    // ── EVIDENCE_GAP ──
    if (factorPct(readiness, 'Evidence') < 50) {
      const sourcedRivals = competitors.filter((c) => c.hasTable || c.hasPricing);
      push({
        id: `citegap:evidence:${article.id}`,
        title: `Back claims with sources — ${title}`,
        category: 'ai-visibility',
        priority: 'medium',
        impact: Math.min(88, 54 + boost),
        confidence: sourcedRivals.length > 0 ? 'high' : 'medium',
        effort: 'medium',
        explanation: sourcedRivals.length > 0
          ? `Rival pages show source-backed data tables/pricing while your page has no attributable references. Link key claims to primary sources.`
          : 'No attributable references found — claims cannot be traced to a source.',
        supportingData: {
          ...baseSupportingData(input, 'EVIDENCE_GAP', sourcedRivals[0] ?? competitors[0] ?? null),
          rivalDomains: sourcedRivals.map((c) => c.domain).slice(0, 3).join(', ') || null,
        },
        recommendedAction: 'Link each key claim to its primary source; add data tables where facts are compared.',
        actionType: 'optimize',
        actionLabel: 'Add sources',
        targetId: article.id,
        targetKind: 'article',
        factors: [
          { name: 'Source shortfall', value: 30, max: 40 },
          { name: 'Revenue/demand weight', value: Math.min(35, boost + 10), max: 35 },
          { name: 'Evidence strength', value: sourcedRivals.length > 0 ? 20 : 12, max: 25 },
        ],
        isEstimate: true,
        source: 'ai-visibility',
      });
    }

    // ── FRESHNESS_GAP (observed dates — not an estimate) ──
    {
      const mine = article.updatedAt && !Number.isNaN(article.updatedAt.getTime())
        ? article.updatedAt.getUTCFullYear()
        : null;
      const fresherRivals = competitors.filter(
        (c) => c.freshnessYear !== null && mine !== null && (c.freshnessYear as number) > (mine as number),
      );
      const staleMine =
        article.updatedAt && !Number.isNaN(new Date(article.updatedAt).getTime())
          ? Math.floor((Date.now() - new Date(article.updatedAt).getTime()) / 86_400_000) >= 180
          : false;
      if (fresherRivals.length > 0 || (staleMine && competitors.length > 0)) {
        push({
          id: `citegap:freshness:${article.id}`,
          title: `Fresher rival content — ${title}`,
          category: 'ai-visibility',
          priority: 'medium',
          impact: Math.min(85, 50 + boost),
          confidence: fresherRivals.length > 0 ? 'high' : 'medium',
          effort: 'medium',
          explanation: fresherRivals.length > 0
            ? `${fresherRivals.map((c) => `${c.domain} (${c.freshnessYear})`).slice(0, 3).join(', ')} show newer content than your page${mine ? ` (${mine})` : ''}. Cited pages are usually recently updated.`
            : 'Your page is untouched for 180+ days while competitors publish in this topic.',
          supportingData: {
            ...baseSupportingData(input, 'FRESHNESS_GAP', fresherRivals[0] ?? competitors[0] ?? null),
            articleYear: mine,
            rivalYears: fresherRivals.map((c) => `${c.domain}:${c.freshnessYear}`).slice(0, 3).join(', ') || null,
          },
          recommendedAction: 'Re-verify facts, update dated sections, and republish.',
          actionType: 'refresh',
          actionLabel: 'Refresh content',
          targetId: article.id,
          targetKind: 'article',
          factors: [
            { name: 'Freshness gap', value: 28, max: 40 },
            { name: 'Revenue/demand weight', value: Math.min(35, boost + 10), max: 35 },
            { name: 'Evidence strength', value: fresherRivals.length > 0 ? 22 : 12, max: 25 },
          ],
          isEstimate: false,
          source: 'ai-visibility',
        });
      }
    }

    // ── ENTITY_GAP ──
    if (factorPct(readiness, 'Entity clarity') < 60 && article.targetKeyword) {
      push({
        id: `citegap:entity:${article.id}`,
        title: `Sharpen entity clarity for “${article.targetKeyword}”`,
        category: 'ai-visibility',
        priority: 'medium',
        impact: Math.min(80, 46 + boost),
        confidence: readiness.confidence === 'low' ? 'low' : 'medium',
        effort: 'low',
        explanation: `The target entity “${article.targetKeyword}” is weakly placed across title, opening, and headings — AI systems resolve ambiguous entities poorly.`,
        supportingData: { ...baseSupportingData(input, 'ENTITY_GAP', competitors[0] ?? null), keyword: article.targetKeyword },
        recommendedAction: 'State the entity in the H1, define it in the opening, and repeat it in one H2.',
        actionType: 'optimize',
        actionLabel: 'Clarify entity',
        targetId: article.id,
        targetKind: 'article',
        factors: [
          { name: 'Entity shortfall', value: 26, max: 40 },
          { name: 'Revenue/demand weight', value: Math.min(35, boost + 10), max: 35 },
          { name: 'Evidence strength', value: 14, max: 25 },
        ],
        isEstimate: true,
        source: 'ai-visibility',
      });
    }

    // ── TOPIC_GAP (thin coverage) ──
    if (factorPct(readiness, 'Topic coverage') < 50) {
      push({
        id: `citegap:topic:${article.id}`,
        title: `Thin topical coverage — ${title}`,
        category: 'ai-visibility',
        priority: 'medium',
        impact: Math.min(80, 44 + boost),
        confidence: readiness.confidence === 'low' ? 'low' : 'medium',
        effort: 'medium',
        explanation: 'Thin pages leave claims unexplained and give AI systems little quotable material.',
        supportingData: { ...baseSupportingData(input, 'TOPIC_GAP', competitors[0] ?? null) },
        recommendedAction: 'Expand with definitions, steps, examples, and an FAQ before chasing citations.',
        actionType: 'refresh',
        actionLabel: 'Expand coverage',
        targetId: article.id,
        targetKind: 'article',
        factors: [
          { name: 'Coverage shortfall', value: 26, max: 40 },
          { name: 'Revenue/demand weight', value: Math.min(35, boost + 10), max: 35 },
          { name: 'Evidence strength', value: 14, max: 25 },
        ],
        isEstimate: true,
        source: 'ai-visibility',
      });
    }

    // ── ORIGINAL_DATA_GAP (plan research, never fabricate results) ──
    if (factorPct(readiness, 'Originality signals') < 40 && (input.commercialMatch || competitors.some((c) => c.hasTable || c.hasComparison))) {
      push({
        id: `citegap:original:${article.id}`,
        title: `No original data — ${title}`,
        category: 'ai-visibility',
        priority: 'medium',
        impact: Math.min(85, 50 + boost),
        confidence: 'medium',
        effort: 'medium',
        explanation: 'The article explains but contains no original data, while comparable pages show data-backed structure. Plan a small comparison, benchmark, or survey — results must be genuinely collected, never invented.',
        supportingData: { ...baseSupportingData(input, 'ORIGINAL_DATA_GAP', competitors.find((c) => c.hasTable || c.hasComparison) ?? null) },
        recommendedAction: 'Use the research planner to design a small study, then publish real results.',
        actionType: 'analyze',
        actionLabel: 'Plan research',
        targetId: article.id,
        targetKind: 'article',
        factors: [
          { name: 'Originality shortfall', value: 28, max: 40 },
          { name: 'Revenue/demand weight', value: Math.min(35, boost + 10), max: 35 },
          { name: 'Evidence strength', value: 14, max: 25 },
        ],
        isEstimate: true,
        source: 'ai-visibility',
      });
    }

    perArticle.sort((a, b) => b.impact - a.impact);
    items.push(...perArticle.slice(0, MAX_ITEMS_PER_ARTICLE));
  }

  items.sort((a, b) => b.impact - a.impact);
  return items.slice(0, 40);
}

// ── DB loader: Source 9 of the detector ─────────────────────────────────────

export async function buildCitationGaps(
  userId: string,
  siteId: string | null,
): Promise<{ items: GrowthOpportunity[]; available: boolean }> {
  const articles = await prisma.article.findMany({
    where: { userId, status: 'PUBLISHED', ...(siteId ? { siteId } : {}) },
    select: {
      id: true, title: true, content: true, excerpt: true, updatedAt: true,
      targetKeyword: true, intent: true, siteId: true,
    },
    orderBy: { updatedAt: 'desc' },
    take: 60,
  });
  if (articles.length === 0) return { items: [], available: false };

  const [insights, sites, campaigns] = await Promise.all([
    prisma.competitorInsight.findMany({
      where: { userId, ...(siteId ? { OR: [{ siteId }, { siteId: null }] } : {}) },
      select: {
        competitorId: true, keyword: true, hasFaq: true, hasTable: true,
        hasComparison: true, hasPricing: true, hasCta: true, wordCount: true,
        capturedAt: true, commercialIntent: true, evidenceJson: true,
        competitor: { select: { domain: true } },
      },
      take: 400,
    }),
    prisma.connectedSite.findMany({ where: { userId }, select: { id: true, url: true } }),
    prisma.affiliateCampaign.findMany({
      where: { userId, isActive: true },
      select: { id: true, productName: true, name: true, network: true, country: true, targetAudience: true },
      take: 50,
    }),
  ]);

  const siteHostById = new Map(sites.map((s) => {
    try {
      return [s.id, new URL(s.url).hostname.toLowerCase().replace(/^www\./, '')] as const;
    } catch {
      return [s.id, null] as const;
    }
  }));

  // GSC 28d impressions per target keyword (demand signal, bounded read).
  const cutoff = new Date();
  cutoff.setUTCDate(cutoff.getUTCDate() - 30);
  const gscRows = await prisma.gscSnapshot.findMany({
    where: { userId, ...(siteId ? { siteId } : {}), dimension: 'query', date: { gte: cutoff } },
    select: { key: true, impressions: true },
    take: 20000,
  });
  const impressionsByKeyword = new Map<string, number>();
  for (const r of gscRows) {
    const k = r.key.trim().toLowerCase();
    impressionsByKeyword.set(k, (impressionsByKeyword.get(k) ?? 0) + r.impressions);
  }

  // Verified revenue per article (period-agnostic totals for prioritization).
  const revenueRows = await prisma.revenueEvent.groupBy({
    by: ['articleId'],
    where: { userId, articleId: { not: null } },
    _sum: { amountCents: true },
  });
  const verifiedByArticle = new Map<string, number>();
  for (const r of revenueRows) {
    if (r.articleId) verifiedByArticle.set(r.articleId, r._sum.amountCents ?? 0);
  }

  const inputs: CitationArticleInput[] = articles.map((a) => {
    const kw = (a.targetKeyword || '').trim().toLowerCase();
    const readiness = assessReadiness({
      title: a.title,
      content: a.content ?? '',
      excerpt: a.excerpt,
      updatedAt: a.updatedAt,
      targetKeyword: a.targetKeyword,
      siteHost: (a.siteId && siteHostById.get(a.siteId)) || null,
    });
    const competitors: CitationCompetitor[] = kw
      ? insights
        .filter((i) => i.keyword.trim().toLowerCase() === kw)
        .map((i) => ({
          domain: i.competitor.domain,
          keyword: i.keyword,
          hasFaq: i.hasFaq,
          hasTable: i.hasTable,
          hasComparison: i.hasComparison,
          hasPricing: i.hasPricing,
          hasCta: i.hasCta,
          wordCount: i.wordCount,
          freshnessYear: evidenceFreshnessYear(i.evidenceJson),
          capturedAt: i.capturedAt,
        }))
      : [];
    const signals = {
      title: a.title,
      targetKeyword: a.targetKeyword,
      intent: a.intent,
      contentHead: (a.content ?? '').slice(0, 4000),
    };
    const commercialMatch = campaigns.some(
      (c) =>
        scoreCandidate(signals, {
          campaignId: c.id,
          linkId: null,
          productName: c.productName,
          campaignName: c.name,
          network: c.network,
          country: c.country,
          targetAudience: c.targetAudience,
        }, 'US') !== null,
    );
    return {
      article: {
        id: a.id,
        title: a.title,
        content: a.content ?? '',
        excerpt: a.excerpt,
        updatedAt: a.updatedAt,
        targetKeyword: a.targetKeyword,
        intent: a.intent,
        siteHost: (a.siteId && siteHostById.get(a.siteId)) || null,
      },
      readiness,
      competitors,
      gscImpressions28d: kw ? (impressionsByKeyword.get(kw) ?? 0) : null,
      verifiedCents: verifiedByArticle.get(a.id) ?? 0,
      hasOffer: checkDensity(a.content ?? '').totalAffiliateLinks > 0,
      commercialMatch,
    };
  });

  return { items: buildCitationGapsFromData(inputs), available: true };
}
