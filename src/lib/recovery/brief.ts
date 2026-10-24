/**
 * Content recovery briefs (Phase 6). Deterministic.
 *
 * A brief separates EVIDENCE (measured before/after-capable windows) from
 * RECOMMENDATIONS (actions). Each recommendation is either executable
 * through an existing versioned executor or explicitly labeled manual —
 * never fake automation.
 *
 * Executable mapping (all reuse existing versioned writers):
 *  REVIEW_AFFILIATE_OFFER → monetization apply (cta / product-box)
 *  IMPROVE_CTA             → monetization apply (cta block)
 *  UPDATE_COMPARISON       → monetization apply (comparison-table)
 *  UPDATE_METADATA         → growth execute (generate-meta)
 * Manual (checklist with deep links, no fake buttons):
 *  REFRESH_CONTENT, IMPROVE_TITLE, IMPROVE_INTERNAL_LINKS
 *  IMPROVE_AI_READINESS → AI Visibility tab (readiness + citation gaps — Phase 8)
 */

import prisma from '@/lib/prisma';
import { aggregateDaily, compareWindows } from '@/lib/gsc-trends';
import { assessArticleRisk } from '@/lib/revenue/risk';
import { diagnoseMonetizationHealth } from '@/lib/monetization/health';
import { parseSections, detectCtaStrength, ctaMatchesIntent, checkDensity } from '@/lib/monetization/placements';
import { matchPageToArticle } from '@/lib/growth/gsc-history';
import { assessReadiness } from '@/lib/ai-visibility/readiness';
import { READINESS_LIMITATION } from '@/lib/ai-visibility/trust';

export type RecoveryActionKind =
  | 'REFRESH_CONTENT'
  | 'IMPROVE_TITLE'
  | 'IMPROVE_CTA'
  | 'REVIEW_AFFILIATE_OFFER'
  | 'IMPROVE_INTERNAL_LINKS'
  | 'UPDATE_COMPARISON'
  | 'UPDATE_METADATA'
  | 'IMPROVE_AI_READINESS';

export interface RecoveryEvidence {
  label: string;
  before: string;
  after: string;
  change: string | null;
  source: 'Google Search Console' | 'Affiliate clicks' | 'Verified revenue' | 'Content store';
}

export interface RecoveryRecommendation {
  action: RecoveryActionKind;
  title: string;
  detail: string;
  executable: boolean;
  executor: 'monetization-apply' | 'growth-execute' | 'manual';
  deepLinkTab: string;
}

export interface RecoveryBrief {
  articleId: string;
  title: string;
  priority: 'high' | 'medium' | 'low';
  evidence: RecoveryEvidence[];
  recommendations: RecoveryRecommendation[];
  baseline: {
    position: number | null;
    clicks28d: number | null;
    affiliateClicks30d: number;
    verifiedCents30d: number;
    measuredAt: string;
  };
  warnings: string[];
  /**
   * Phase 8: structural citation-readiness snapshot for this article.
   * Always computed from the article's own content (READINESS_SIGNAL) —
   * never observed AI citations. Null only when content is empty.
   */
  aiVisibility: {
    score: number;
    weakestFactors: string[];
    openGaps: number;
    limitation: string;
  } | null;
}

const WINDOW_DAYS = 28;

export async function buildRecoveryBrief(userId: string, articleId: string): Promise<RecoveryBrief | null> {
  const article = await prisma.article.findFirst({
    where: { id: articleId, userId },
    select: {
      id: true, title: true, targetKeyword: true, intent: true, content: true,
      slug: true, publishedUrl: true, siteId: true, updatedAt: true, excerpt: true,
    },
  });
  if (!article) return null;

  const now = Date.now();
  const since = new Date(now - (2 * WINDOW_DAYS - 1) * 86_400_000);
  const [clicks, events, sites, versions] = await Promise.all([
    prisma.affiliateClick.findMany({
      where: { userId, articleId, createdAt: { gte: since } },
      select: { createdAt: true, campaignId: true },
    }),
    prisma.revenueEvent.findMany({
      where: { userId, articleId, occurredAt: { gte: since } },
      select: { occurredAt: true, amountCents: true, currency: true },
    }),
    prisma.connectedSite.findMany({ where: { userId }, select: { id: true, url: true } }),
    prisma.articleVersion.count({ where: { articleId, userId } }),
  ]);

  const siteUrl = (article.siteId && sites.find((s) => s.id === article.siteId)?.url) || '';
  const refs = [{ id: article.id, slug: article.slug, publishedUrl: article.publishedUrl }];
  const snaps = await prisma.gscSnapshot.findMany({
    where: { userId, dimension: 'page', windowDays: 1, date: { gte: since } },
    select: { key: true, date: true, clicks: true, impressions: true, ctr: true, position: true },
    take: 20000,
  });
  const mine = snaps
    .filter((s) => matchPageToArticle(s.key, siteUrl, refs) === article.id)
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  const half = Math.floor(mine.length / 2);
  const toMetric = (r: (typeof mine)[number]) => ({ clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position });
  const hasGsc = mine.length >= 8;
  const curAgg = hasGsc ? aggregateDaily(mine.slice(half).map(toMetric)) : null;
  const prevAgg = hasGsc ? aggregateDaily(mine.slice(0, half).map(toMetric)) : null;
  const gscCmp = curAgg && prevAgg ? compareWindows(curAgg, prevAgg) : null;

  const split = now - WINDOW_DAYS * 86_400_000;
  const clicksCur = clicks.filter((c) => c.createdAt.getTime() >= split).length;
  const clicksPrev = clicks.length - clicksCur;
  const revByCur = (list: typeof events, from: number) =>
    list.filter((e) => e.occurredAt.getTime() >= from).reduce((s, e) => s + e.amountCents, 0);
  const revCur = revByCur(events, split);
  const revPrev = events.filter((e) => e.occurredAt.getTime() < split).reduce((s, e) => s + e.amountCents, 0);

  const risk = assessArticleRisk({
    gscCur: curAgg,
    gscPrev: prevAgg,
    clicksCur,
    clicksPrev,
    currency: events.length > 0 ? events[0].currency : null,
    revenueCurCents: revCur,
    revenuePrevCents: revPrev,
  });

  const evidence: RecoveryEvidence[] = [];
  const fmtPct = (v: number | null) => (v === null ? 'insufficient data' : `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`);
  if (gscCmp) {
    evidence.push({
      label: 'Search position',
      before: prevAgg ? `#${prevAgg.position.toFixed(1)}` : 'unknown',
      after: curAgg ? `#${curAgg.position.toFixed(1)}` : 'unknown',
      change: gscCmp.positionChange !== null ? `${gscCmp.positionChange > 0 ? 'worsened by' : 'improved by'} ${Math.abs(gscCmp.positionChange).toFixed(1)} places` : null,
      source: 'Google Search Console',
    });
    evidence.push({
      label: 'Search clicks (28d halves)',
      before: String(Math.round(prevAgg?.clicks ?? 0)),
      after: String(Math.round(curAgg?.clicks ?? 0)),
      change: fmtPct(gscCmp.clicksChangePct),
      source: 'Google Search Console',
    });
  } else {
    evidence.push({
      label: 'Search performance',
      before: 'unknown',
      after: 'unknown',
      change: null,
      source: 'Google Search Console',
    });
  }
  evidence.push({
    label: 'Affiliate clicks (30d vs prior)',
    before: String(clicksPrev),
    after: String(clicksCur),
    change: clicksPrev > 0 ? fmtPct(((clicksCur - clicksPrev) / clicksPrev) * 100) : null,
    source: 'Affiliate clicks',
  });
  evidence.push({
    label: 'Verified revenue (30d vs prior)',
    before: `${revPrev}¢`,
    after: `${revCur}¢`,
    change: revPrev > 0 ? fmtPct(((revCur - revPrev) / revPrev) * 100) : null,
    source: 'Verified revenue',
  });
  evidence.push({
    label: 'Edit history',
    before: `${versions} version snapshot(s)`,
    after: `last edited ${article.updatedAt.toISOString().slice(0, 10)}`,
    change: null,
    source: 'Content store',
  });

  // Recommendations from deterministic signals.
  const recommendations: RecoveryRecommendation[] = [];
  const commercial = article.intent === 'commercial' || article.intent === 'transactional';
  const sections = parseSections(article.content ?? '');
  const hasComparison = sections.some((s) => s.kind === 'comparison');
  const hasDecision = sections.some((s) => s.kind === 'comparison' || s.kind === 'verdict' || s.kind === 'review');
  const paras = (article.content ?? '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const ctaOk = ctaMatchesIntent(article.intent, detectCtaStrength(paras.slice(-2).join(' ')));
  const placed = checkDensity(article.content ?? '').totalAffiliateLinks > 0;

  if (gscCmp && gscCmp.positionChange !== null && gscCmp.positionChange >= 3) {
    recommendations.push({
      action: 'REFRESH_CONTENT',
      title: 'Refresh outdated sections',
      detail: 'Position deteriorated measurably — re-check facts, dates, and intent coverage against the current SERP, then republish',
      executable: false,
      executor: 'manual',
      deepLinkTab: 'editor',
    });
  }
  if (commercial && !hasComparison) {
    recommendations.push({
      action: 'UPDATE_COMPARISON',
      title: 'Add a missing comparison section',
      detail: 'Buyer-intent page with no comparison block — generate one from real campaign data and review before applying',
      executable: true,
      executor: 'monetization-apply',
      deepLinkTab: 'monetization',
    });
  }
  if (!ctaOk) {
    recommendations.push({
      action: 'IMPROVE_CTA',
      title: commercial ? 'Strengthen the closing CTA' : 'Add a decision-point CTA',
      detail: 'The closing does not match buyer intent — apply a reviewed CTA line',
      executable: true,
      executor: 'monetization-apply',
      deepLinkTab: 'monetization',
    });
  }
  if (placed && risk.severity === 'monetizing') {
    recommendations.push({
      action: 'REVIEW_AFFILIATE_OFFER',
      title: 'Review offer quality and placement',
      detail: 'Traffic holds while monetization efficiency slips (associated signal) — re-check the offer, EPC calibration, and placement before rewriting content',
      executable: true,
      executor: 'monetization-apply',
      deepLinkTab: 'monetization',
    });
  }
  recommendations.push({
    action: 'UPDATE_METADATA',
    title: 'Refresh title and meta description',
    detail: 'One-click generated, previewed, then applied — never auto-overwritten',
    executable: true,
    executor: 'growth-execute',
    deepLinkTab: 'history',
  });
  recommendations.push({
    action: 'IMPROVE_TITLE',
    title: 'Re-align the H1/H2 structure with intent',
    detail: 'Manual edit: tighten headings around the measured query intent, then re-score',
    executable: false,
    executor: 'manual',
    deepLinkTab: 'editor',
  });
  recommendations.push({
    action: 'IMPROVE_INTERNAL_LINKS',
    title: 'Strengthen internal links',
    detail: 'Review and apply suggested internal links from Content Strategy',
    executable: false,
    executor: 'manual',
    deepLinkTab: 'content-strategy',
  });

  if (!hasDecision && !commercial) {
    recommendations.push({
      action: 'REFRESH_CONTENT',
      title: 'Expand thin informational coverage',
      detail: 'Add definitions, steps, and an FAQ to earn citations and snippet eligibility',
      executable: false,
      executor: 'manual',
      deepLinkTab: 'editor',
    });
  }

  // Phase 8: citation-readiness evidence + one manual pointer to AI Visibility.
  // Structural signal only — the limitation travels with the score everywhere.
  const hasContent = (article.content ?? '').trim().length > 0;
  const readiness = hasContent
    ? assessReadiness({
      title: article.title,
      content: article.content ?? '',
      excerpt: article.excerpt,
      updatedAt: article.updatedAt,
      targetKeyword: article.targetKeyword,
    })
    : null;
  const openGaps = await prisma.growthOpportunity.count({
    where: {
      userId, category: 'ai-visibility', targetKind: 'article', targetId: article.id,
      status: { in: ['NEW', 'SEEN', 'IN_PROGRESS'] },
    },
  });
  const aiVisibility = readiness
    ? {
      score: readiness.score,
      weakestFactors: readiness.factors
        .filter((f) => f.value < (f.max * 2) / 3)
        .map((f) => f.name),
      openGaps,
      limitation: READINESS_LIMITATION,
    }
    : null;
  if (readiness && aiVisibility) {
    evidence.push({
      label: 'Citation readiness (structural)',
      before: `${aiVisibility.score}/100`,
      after: aiVisibility.weakestFactors.length > 0
        ? `weakest: ${aiVisibility.weakestFactors.join(', ')}`
        : 'no weak factors',
      change: openGaps > 0 ? `${openGaps} open citation gap(s)` : null,
      source: 'Content store',
    });
    if (readiness.score < 55) {
      recommendations.push({
        action: 'IMPROVE_AI_READINESS',
        title: 'Raise citation readiness in AI Visibility',
        detail: `Structural readiness is ${readiness.score}/100 — add extractable FAQ/takeaway blocks and close the ${openGaps} open citation gap(s) from the AI Visibility tab. No AI citations are measured or promised.`,
        executable: false,
        executor: 'manual',
        deepLinkTab: 'ai-visibility',
      });
    }
  }

  const priority = risk.severity === 'severe' ? 'high' : risk.severity === 'healthy' ? 'low' : 'medium';
  const warnings: string[] = [];
  if (!hasGsc) warnings.push('No Search Console history for this page — traffic evidence is unavailable.');
  if (clicks.length === 0 && events.length === 0) warnings.push('No click or revenue data — recovery targets search performance only.');

  return {
    articleId: article.id,
    title: article.title,
    priority,
    evidence,
    recommendations,
    baseline: {
      position: curAgg ? Math.round(curAgg.position * 10) / 10 : null,
      clicks28d: curAgg ? Math.round(curAgg.clicks) : null,
      affiliateClicks30d: clicksCur,
      verifiedCents30d: revCur,
      measuredAt: new Date(now).toISOString(),
    },
    warnings,
    aiVisibility,
  };
}
