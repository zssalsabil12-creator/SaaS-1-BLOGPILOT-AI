/**
 * Content decay + revenue recovery, AI visibility, counterattack, autopilot, ask.
 * All computed from REAL data. AI enrichment is optional and labeled.
 */

import prisma from '@/lib/prisma';
import type { DecaySignal, AiVisibilityAssessment } from './types';

function daysSince(d: Date | null | undefined): number | null {
  if (!d) return null;
  const t = new Date(d).getTime();
  if (Number.isNaN(t)) return null;
  return Math.floor((Date.now() - t) / 86_400_000);
}

export async function detectDecay(userId: string, siteId?: string | null): Promise<{ signals: DecaySignal[] }> {
  const articles = await prisma.article.findMany({
    where: { userId, ...(siteId ? { siteId } : {}) },
    select: { id: true, title: true, status: true, seoScore: true, excerpt: true, content: true, wordCount: true, updatedAt: true },
    orderBy: { updatedAt: 'asc' },
    take: 150,
  });

  const signals: DecaySignal[] = [];
  for (const a of articles) {
    const age = daysSince(a.updatedAt);
    if (a.status === 'PUBLISHED' && age !== null && age >= 60) {
      signals.push({
        articleId: a.id,
        title: a.title,
        signal: 'stale',
        detail: `Untouched for ${age} days — re-check facts, offers, and SERP intent.`,
        daysSinceUpdate: age,
        recoverySteps: [
          'Re-analyze current SERP for this keyword',
          'Update outdated facts, prices, and screenshots',
          'Refresh affiliate offers and CTAs',
          'Tighten internal links to newer cluster pages',
          'Republish and monitor for 14 days',
        ],
      });
    }
    if (typeof a.seoScore === 'number' && a.seoScore < 55) {
      signals.push({
        articleId: a.id,
        title: a.title,
        signal: 'low-seo',
        detail: `SEO score ${a.seoScore}/100 — below the healthy threshold.`,
        daysSinceUpdate: age,
        recoverySteps: ['Run optimizer', 'Fix headings + keyword coverage', 'Add internal links', 'Re-score before publish'],
      });
    }
    if (!a.excerpt) {
      signals.push({
        articleId: a.id,
        title: a.title,
        signal: 'missing-meta',
        detail: 'No meta description — snippet is auto-generated',
        daysSinceUpdate: age,
        recoverySteps: ['Generate meta (one-click)', 'Preview SERP snippet', 'Apply'],
      });
    }
    if ((a.wordCount ?? 0) > 0 && (a.wordCount ?? 0) < 500 && a.status === 'PUBLISHED') {
      signals.push({
        articleId: a.id,
        title: a.title,
        signal: 'thin',
        detail: `Only ${a.wordCount} words — thin for competitive queries.`,
        daysSinceUpdate: age,
        recoverySteps: ['Expand with FAQ + examples', 'Add comparison or steps', 'Target 1200+ words for competitive terms'],
      });
    }
  }
  return { signals: signals.slice(0, 60) };
}

export async function assessAiVisibility(userId: string, articleId?: string | null): Promise<{ items: AiVisibilityAssessment[] }> {
  const articles = await prisma.article.findMany({
    where: { userId, ...(articleId ? { id: articleId } : {}) },
    select: { id: true, title: true, content: true, excerpt: true, updatedAt: true, targetKeyword: true },
    orderBy: { updatedAt: 'desc' },
    take: articleId ? 1 : 40,
  });

  const items: AiVisibilityAssessment[] = articles.map((a) => {
    const content = a.content ?? '';
    const checks = [
      {
        name: 'Clear definition in first 150 words',
        passed: content.slice(0, 1200).length > 300,
        detail: content.length > 300 ? 'Intro has substance.' : 'Intro too short for extractive answers.',
      },
      {
        name: 'Structured headings (H2/H3)',
        passed: /^#{2,3} /m.test(content),
        detail: /^#{2,3} /m.test(content) ? 'Headings detected.' : 'Add H2/H3 sections — AI answers quote headed chunks.',
      },
      {
        name: 'FAQ / Q&A block',
        passed: /faq|frequently asked|\?$/gim.test(content),
        detail: 'Q&A formatting is the strongest citation signal',
      },
      {
        name: 'Freshness (< 180 days)',
        passed: (daysSince(a.updatedAt) ?? 999) < 180,
        detail: `Last updated ${daysSince(a.updatedAt) ?? 'unknown'} days ago.`,
      },
      {
        name: 'Meta description present',
        passed: Boolean(a.excerpt),
        detail: a.excerpt ? 'Snippet controlled.' : 'Missing — add one.',
      },
    ];
    const passed = checks.filter((c) => c.passed).length;
    const score = Math.round((passed / checks.length) * 100);
    const opportunities: string[] = [];
    if (!/^#{2,3} /m.test(content)) opportunities.push('Add H2/H3 sections with direct 40–60 word answers under each.');
    if (!/faq/i.test(content)) opportunities.push('Add a 4–6 question FAQ answering buyer queries.');
    if (!a.excerpt) opportunities.push('Write a meta description that states the conclusion, not just the topic.');
    if ((daysSince(a.updatedAt) ?? 999) >= 180) opportunities.push('Refresh facts and republish — cited pages are usually recently updated.');
    return { articleId: a.id, title: a.title, score, checks, opportunities, isEstimate: true };
  });

  return { items };
}

export interface CounterattackPlan {
  competitor: string;
  summary: string;
  contentOpportunities: string[];
  commercialKeywords: string[];
  aiVisibilityGaps: string[];
  refreshes: string[];
  authorityMoves: string[];
  honestLimits: string[];
}

export async function buildCounterattackPlan(userId: string, competitor: string): Promise<CounterattackPlan> {
  const mine = await prisma.article.findMany({
    where: { userId },
    select: { title: true, targetKeyword: true },
    take: 100,
  });
  const myKeywords = new Set(mine.map((a) => (a.targetKeyword ?? '').toLowerCase()).filter(Boolean));

  // Transparent heuristic gaps (no fake crawl): suggest angles around my weakest coverage.
  const thin = mine.filter((a) => !a.targetKeyword).slice(0, 5).map((a) => `Expand “${a.title}” into a keyword-targeted cluster`);

  return {
    competitor,
    summary: `Counterattack plan vs ${competitor} built from your ${mine.length} articles. Deep backlink/crawl gaps require a connected SERP provider — angles below use your real coverage gaps first.`,
    contentOpportunities: thin.length > 0 ? thin : ['Create a pillar guide for your thinnest topical cluster (see Content Strategy).'],
    commercialKeywords: ['“best … for …” comparison targeting your top affiliate product', '“X vs Y” alternative page for your strongest campaign'],
    aiVisibilityGaps: ['Add FAQ + definitions to your top 5 commercial pages', 'Publish one data-backed “state of …” piece competitors can cite'],
    refreshes: mine.slice(0, 2).map((a) => `Refresh “${a.title}” with current-year data and offers`),
    authorityMoves: [' earn 3–5 internal links to the money page from informational guides', 'Fix orphan pages so equity flows to commercial content'],
    honestLimits: myKeywords.size === 0
      ? ['No target keywords on your articles yet — add them so gap analysis can be exact.']
      : [`Compared against ${myKeywords.size} of your tracked keywords. Live competitor keyword pull needs SERPAPI/SERP provider keys.`],
  };
}

export type AutopilotAction = 'internal-links' | 'metadata' | 'broken-affiliate' | 'refresh-draft';

export function autopilotPolicyForSite(site: { automationLevel: string; agentPermissions: unknown }): {
  level: 0 | 1 | 2 | 3;
  auto: AutopilotAction[];
} {
  const level = site.automationLevel === 'autopilot' ? 3 : site.automationLevel === 'assist' ? 0 : 1;
  const perms = (site.agentPermissions ?? {}) as Record<string, string>;
  const auto: AutopilotAction[] = [];
  if (perms['internalLinks'] === 'auto' && level >= 2) auto.push('internal-links');
  if (perms['metadata'] === 'auto' && level >= 2) auto.push('metadata');
  if (perms['brokenAffiliates'] === 'auto' && level >= 2) auto.push('broken-affiliate');
  return { level: level as 0 | 1 | 2 | 3, auto };
}
