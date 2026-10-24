/**
 * AI Growth Opportunity detector.
 *
 * Merges REAL project data into one prioritized feed:
 *  - existing opportunity-center (GSC + topical + internal links + affiliate)
 *  - articles with weak SEO / missing meta / stale / drafts
 *  - monetization gaps (commercial articles without affiliate links)
 *  - AI-visibility gaps (thin structure, no FAQ/signals)
 *  - GSC historical trends (stored snapshots: ranking loss, traffic decline,
 *    CTR opportunities, quick wins — Phase 4, Source 5)
 *  - Citation gaps (readiness vs competitor structure + demand — Phase 8,
 *    Source 9)
 *
 * Never fabricates search volume, rankings, traffic, or revenue.
 */

import prisma from '@/lib/prisma';
import { buildOpportunityCenter, type CenterItem } from '@/lib/opportunity-center';
import { buildHistoryOpportunities } from './gsc-history';
import { buildMonetizationGaps } from './monetization-gaps';
import { buildRevenueGaps } from './revenue-gaps';
import { buildCompetitorGaps } from '../competitors/gaps';
import { buildCitationGaps } from '../ai-visibility/citation-gaps';
import type { GrowthOpportunity, GrowthCategory, GrowthPriority, GrowthEffort } from './types';
import { scoreRevenueOpportunity, commercialIntentForKeyword } from './revenue-scoring';

function priorityFor(impact: number): GrowthPriority {
  if (impact >= 75) return 'critical';
  if (impact >= 55) return 'high';
  if (impact >= 35) return 'medium';
  return 'low';
}

/** Center difficulty → persisted effort (rounded, documented). */
function effortForDifficulty(d: string): GrowthEffort {
  if (d === 'easy') return 'low';
  if (d === 'hard') return 'high';
  return 'medium';
}

function categoryForCenter(type: CenterItem['type']): GrowthCategory {
  switch (type) {
    case 'quick-win':
    case 'ctr-opportunity':
      return 'seo';
    case 'refresh':
      return 'recovery';
    case 'new-content':
    case 'topic-gap':
      return 'content';
    case 'internal-link':
      return 'seo';
    case 'cannibalization':
      return 'seo';
    case 'affiliate':
      return 'monetization';
  }
}

function actionForCenter(type: CenterItem['type']): GrowthOpportunity['actionType'] {
  switch (type) {
    case 'quick-win':
      return 'optimize';
    case 'ctr-opportunity':
      return 'optimize';
    case 'refresh':
      return 'refresh';
    case 'new-content':
    case 'topic-gap':
      return 'generate';
    case 'internal-link':
      return 'fix';
    case 'cannibalization':
      return 'analyze';
    case 'affiliate':
      return 'add-affiliate';
  }
}

function daysSince(d: Date | null | undefined): number | null {
  if (!d) return null;
  const t = new Date(d).getTime();
  if (Number.isNaN(t)) return null;
  return Math.floor((Date.now() - t) / 86_400_000);
}

export async function detectGrowthOpportunities(
  userId: string,
  siteId: string | null,
): Promise<{ items: GrowthOpportunity[]; sources: Record<string, string> }> {
  const items: GrowthOpportunity[] = [];
  const sources: Record<string, string> = {};

  // ── 1. Existing intelligence center (GSC + topical + links + affiliate) ──
  try {
    const center = await buildOpportunityCenter(userId, siteId);
    Object.assign(sources, center.sources);
    for (const c of center.items.slice(0, 30)) {
      // Enrich commercial items with revenue-aware scoring (transparent).
      const commercial = commercialIntentForKeyword(c.target || c.title);
      const rev = scoreRevenueOpportunity({
        rankingPotential: Math.min(100, c.impactScore + 10),
        commercialIntent: commercial.score,
        trafficPotential: Math.min(100, c.impactScore),
        affiliateAvailability: c.type === 'affiliate' ? 85 : 40,
        conversionPotential: commercial.score >= 60 ? 65 : 30,
        competitiveGap: 50,
        aiVisibilityOpportunity: 45,
      });
      items.push({
        id: `center:${c.id}`,
        title: c.title,
        category: categoryForCenter(c.type),
        priority: priorityFor(c.impactScore),
        impact: c.impactScore,
        confidence: c.confidence,
        effort: effortForDifficulty(c.difficulty),
        explanation: c.why.join(' '),
        supportingData: {
          target: c.target,
          source: c.source,
          difficulty: c.difficulty,
          revenueEstimate: rev.revenueRange ?? 'Not available',
        },
        recommendedAction: c.actionLabel,
        actionType: actionForCenter(c.type),
        actionLabel: c.actionLabel,
        targetId: null,
        targetKind: c.type === 'affiliate' ? 'campaign' : 'keyword',
        factors: [...c.factors, ...rev.factors.slice(1, 3)],
        isEstimate: true,
        source: c.source,
      });
    }
  } catch (err) {
    console.warn('[growth] opportunity-center failed:', err instanceof Error ? err.message : err);
  }

  // ── 2. Article-level signals (always available, 100% real) ──
  const articles = await prisma.article.findMany({
    where: { userId, ...(siteId ? { siteId } : {}) },
    select: {
      id: true, title: true, status: true, seoScore: true, excerpt: true,
      slug: true, targetKeyword: true, intent: true, wordCount: true,
      updatedAt: true, createdAt: true, content: true,
    },
    orderBy: { updatedAt: 'desc' },
    take: 200,
  });

  sources['content-analysis'] = articles.length > 0 ? 'connected' : 'not_connected';

  const affiliateLinks = await prisma.link.findMany({
    where: { userId, affiliate: true, active: true },
    select: { id: true, targetKeyword: true, campaignId: true },
    take: 200,
  });
  sources['affiliate'] = affiliateLinks.length > 0 ? 'connected' : 'not_connected';

  for (const a of articles) {
    const age = daysSince(a.updatedAt);

    // Missing meta description → one-click generate
    if (!a.excerpt && a.status !== 'SCHEDULED') {
      items.push({
        id: `meta:${a.id}`,
        title: `Missing meta description — “${a.title.slice(0, 60)}”`,
        category: 'technical',
        priority: 'medium',
        impact: 42,
        confidence: 'high',
        effort: 'low',
        explanation: 'Search snippet falls back to auto-extracted text, which usually lowers click-through.',
        supportingData: { articleId: a.id, status: a.status, seoScore: a.seoScore ?? 'Not available' },
        recommendedAction: 'Generate a compelling meta description and apply it.',
        actionType: 'optimize',
        actionLabel: 'Generate meta',
        targetId: a.id,
        targetKind: 'article',
        factors: [
          { name: 'CTR uplift potential', value: 22, max: 40 },
          { name: 'Effort (one-click)', value: 20, max: 30 },
          { name: 'Data confidence', value: 18, max: 30 },
        ],
        isEstimate: true,
        source: 'content-analysis',
      });
    }

    // Weak SEO score
    if (typeof a.seoScore === 'number' && a.seoScore < 60) {
      items.push({
        id: `seo:${a.id}`,
        title: `Weak SEO score (${a.seoScore}) — “${a.title.slice(0, 60)}”`,
        category: 'seo',
        priority: a.seoScore < 40 ? 'high' : 'medium',
        impact: Math.max(30, 90 - a.seoScore),
        confidence: 'high',
        effort: 'medium',
        explanation: `On-page score ${a.seoScore}/100. Headings, keyword coverage, or internal links likely need work.`,
        supportingData: { articleId: a.id, seoScore: a.seoScore, wordCount: a.wordCount ?? 'Not available' },
        recommendedAction: 'Run the optimizer, review suggestions, and apply them.',
        actionType: 'optimize',
        actionLabel: 'Optimize',
        targetId: a.id,
        targetKind: 'article',
        factors: [
          { name: 'Ranking headroom', value: Math.min(50, 90 - a.seoScore), max: 60 },
          { name: 'Content exists (no new draft needed)', value: 20, max: 25 },
          { name: 'Effort', value: 10, max: 15 },
        ],
        isEstimate: true,
        source: 'content-analysis',
      });
    }

    // Stale published content → decay / recovery
    if (a.status === 'PUBLISHED' && age !== null && age >= 90) {
      items.push({
        id: `decay:${a.id}`,
        title: `Possibly outdated — “${a.title.slice(0, 60)}” (${age}d untouched)`,
        category: 'recovery',
        priority: age >= 180 ? 'high' : 'medium',
        impact: age >= 180 ? 68 : 52,
        confidence: 'medium',
        effort: 'medium',
        explanation: `Published content untouched for ${age} days. Facts, offers, screenshots, and SERP intent may have shifted.`,
        supportingData: { articleId: a.id, daysSinceUpdate: age, status: a.status },
        recommendedAction: 'Re-analyze the SERP, refresh outdated sections, and republish.',
        actionType: 'refresh',
        actionLabel: 'Recover',
        targetId: a.id,
        targetKind: 'article',
        factors: [
          { name: 'Freshness risk', value: 30, max: 40 },
          { name: 'Existing equity to protect', value: 25, max: 35 },
          { name: 'Effort', value: 10, max: 25 },
        ],
        isEstimate: true,
        source: 'content-analysis',
      });
    }

    // Commercial article without affiliate coverage
    const commercial = a.intent === 'commercial' || a.intent === 'transactional';
    if (commercial && a.status !== 'SCHEDULED') {
      const text = `${a.title} ${a.targetKeyword ?? ''}`.toLowerCase();
      const covered = affiliateLinks.some((l) => {
        const k = (l.targetKeyword ?? '').toLowerCase();
        return k.length > 3 && text.includes(k);
      });
      if (!covered) {
        items.push({
          id: `monetize:${a.id}`,
          title: `Monetization gap — “${a.title.slice(0, 60)}”`,
          category: 'monetization',
          priority: 'high',
          impact: 71,
          confidence: 'medium',
          effort: 'medium',
          explanation: 'Commercial-intent article with no matched affiliate offer in your library. Adding a relevant product block can turn readers into revenue.',
          supportingData: { articleId: a.id, intent: a.intent, keyword: a.targetKeyword ?? 'Not available' },
          recommendedAction: 'Match affiliate products and insert a product box + CTA.',
          actionType: 'add-affiliate',
          actionLabel: 'Monetize',
          targetId: a.id,
          targetKind: 'article',
          factors: [
            { name: 'Commercial intent', value: 28, max: 35 },
            { name: 'Zero current monetization', value: 25, max: 35 },
            { name: 'Effort', value: 18, max: 30 },
          ],
          isEstimate: true,
          source: 'affiliate',
        });
      }
    }

    // AI-visibility gap: thin / unstructured
    const contentLen = a.content?.length ?? 0;
    const hasFaq = /faq|frequently asked/i.test(a.content ?? '');
    if (a.status === 'PUBLISHED' && (contentLen < 4000 || !hasFaq)) {
      items.push({
        id: `aivis:${a.id}`,
        title: `Weak AI-citation signals — “${a.title.slice(0, 60)}”`,
        category: 'ai-visibility',
        priority: 'medium',
        impact: 48,
        confidence: 'low',
        effort: 'low',
        explanation: contentLen < 4000
          ? 'Short, thin pages are rarely cited by AI answers. Add definitions, steps, data, and an FAQ.'
          : 'No FAQ block detected. Q&A structure is one of the strongest citation signals.',
        supportingData: { articleId: a.id, chars: contentLen, hasFaq: hasFaq ? 'yes' : 'no' },
        recommendedAction: 'Strengthen definitions, add FAQ + key-takeaways, verify facts.',
        actionType: 'optimize',
        actionLabel: 'Close AI gap',
        targetId: a.id,
        targetKind: 'article',
        factors: [
          { name: 'Citation headroom', value: 25, max: 50 },
          { name: 'Effort', value: 15, max: 30 },
          { name: 'Evidence strength', value: 8, max: 20 },
        ],
        isEstimate: true,
        source: 'ai-analysis',
      });
    }
  }

  // Drafts awaiting publish
  const drafts = articles.filter((a) => a.status === 'DRAFT').slice(0, 3);
  for (const d of drafts) {
    items.push({
      id: `draft:${d.id}`,
      title: `Draft ready to ship — “${d.title.slice(0, 60)}”`,
      category: 'content',
      priority: 'medium',
      impact: 45,
      confidence: 'high',
      effort: 'low',
      explanation: 'Finished drafts earn nothing until published. Review the quality gate and publish.',
      supportingData: { articleId: d.id, status: d.status },
      recommendedAction: 'Open the quality gate and publish.',
      actionType: 'publish',
      actionLabel: 'Review & publish',
      targetId: d.id,
      targetKind: 'article',
      factors: [
        { name: 'Sunk effort to unlock', value: 30, max: 50 },
        { name: 'Effort to ship', value: 15, max: 50 },
      ],
      isEstimate: false,
      source: 'content-analysis',
    });
  }

  // ── 5. GSC historical trends (stored snapshots only — never live calls) ──
  try {
    const history = await buildHistoryOpportunities(userId, siteId);
    sources['gsc-history'] = history.available ? 'connected' : 'not_connected';
    items.push(...history.items);
  } catch (err) {
    console.warn('[growth] gsc-history source failed:', err instanceof Error ? err.message : err);
    sources['gsc-history'] = 'not_connected';
  }

  // ── 6. Monetization gaps (campaigns/links/clicks/GSC — Phase 5) ──
  try {
    const gaps = await buildMonetizationGaps(userId, siteId);
    sources['monetization-engine'] = gaps.available ? 'connected' : 'not_connected';
    items.push(...gaps.items);
  } catch (err) {
    console.warn('[growth] monetization-gaps source failed:', err instanceof Error ? err.message : err);
    sources['monetization-engine'] = 'not_connected';
  }

  // ── 7. Revenue gaps (verified revenue + GSC + clicks — Phase 6) ──
  try {
    const revenue = await buildRevenueGaps(userId, siteId);
    sources['revenue-engine'] = revenue.available ? 'connected' : 'not_connected';
    items.push(...revenue.items);
  } catch (err) {
    console.warn('[growth] revenue-gaps source failed:', err instanceof Error ? err.message : err);
    sources['revenue-engine'] = 'not_connected';
  }

  // ── 8. Competitor gaps (stored evidence + user GSC — Phase 7) ──
  try {
    const comp = await buildCompetitorGaps(userId, siteId);
    sources['competitor-intelligence'] = comp.available ? 'connected' : 'not_connected';
    items.push(...comp.items);
  } catch (err) {
    console.warn('[growth] competitor-gaps source failed:', err instanceof Error ? err.message : err);
    sources['competitor-intelligence'] = 'not_connected';
  }

  // ── 9. Citation gaps (readiness vs competitor structure — Phase 8) ──
  try {
    const cite = await buildCitationGaps(userId, siteId);
    sources['ai-visibility'] = cite.available ? 'connected' : 'not_connected';
    items.push(...cite.items);
  } catch (err) {
    console.warn('[growth] citation-gaps source failed:', err instanceof Error ? err.message : err);
    sources['ai-visibility'] = 'not_connected';
  }

  items.sort((a, b) => b.impact - a.impact);
  return { items: items.slice(0, 60), sources };
}
