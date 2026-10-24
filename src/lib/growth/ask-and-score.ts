/**
 * Content Revenue Score per article + Ask Your Growth Engine.
 * Scores are computed from REAL article/link/campaign signals.
 */

import prisma from '@/lib/prisma';
import type { ContentRevenueScore } from './types';
import { detectGrowthOpportunities } from './detector';
import { buildRevenueAnalytics } from './revenue-analytics';
import { assessAiVisibility } from './insights';
import { matchMonetization } from './monetization';

function clamp(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export async function scoreArticleRevenue(userId: string, articleId: string): Promise<ContentRevenueScore | null> {
  const a = await prisma.article.findFirst({
    where: { id: articleId, userId },
    select: { id: true, title: true, seoScore: true, intent: true, content: true, wordCount: true, excerpt: true, targetKeyword: true },
  });
  if (!a) return null;

  const content = a.content ?? '';
  const words = a.wordCount ?? content.split(/\s+/).length;
  const commercial = a.intent === 'commercial' || a.intent === 'transactional';

  const seoScore = typeof a.seoScore === 'number' ? a.seoScore : null;
  const contentQuality = clamp(Math.min(100, (words / 2000) * 70 + (seoScore ?? 50) * 0.3));
  const intentMatch = commercial ? 85 : a.intent === 'informational' ? 60 : 50;
  const rankingPotential = seoScore !== null ? clamp(seoScore * 0.7 + (words >= 1200 ? 20 : 5)) : null;
  const aiChecks = (await assessAiVisibility(userId, a.id)).items[0];
  const monet = await matchMonetization(userId, a.id);
  // Real performance evidence upgrades the match-based score (never replaces it).
  const since30d = new Date(Date.now() - 30 * 86_400_000);
  const [clicks30d, verifiedRows] = await Promise.all([
    prisma.affiliateClick.count({ where: { userId, articleId: a.id, createdAt: { gte: since30d } } }),
    prisma.revenueEvent.findMany({ where: { userId, articleId: a.id }, select: { amountCents: true } }),
  ]);
  const verifiedCents = verifiedRows.reduce((s, r) => s + r.amountCents, 0);
  let monetizationScore = monet.opportunities.length > 0
    ? clamp(60 + Math.min(40, monet.opportunities[0].relevance * 0.4))
    : commercial ? 35 : 20;
  if (verifiedCents > 0) monetizationScore = Math.max(monetizationScore, 85);
  else if (clicks30d > 0) monetizationScore = Math.min(100, monetizationScore + 10);

  const parts = [seoScore ?? 50, contentQuality, intentMatch, rankingPotential ?? 50, aiChecks?.score ?? 50, commercial ? 80 : 40, monetizationScore];
  const total = clamp(parts.reduce((s, v) => s + v, 0) / parts.length);

  const why: string[] = [];
  if (commercial) why.push('Strong commercial intent — readers arrive ready to compare/buy.');
  else why.push('Informational intent — monetize with contextual recommendations, not hard sells.');
  if (monet.opportunities.length > 0) why.push(`${monet.opportunities.length} relevant affiliate opportunit${monet.opportunities.length > 1 ? 'ies' : 'y'} matched from your library.`);
  else why.push('No matched affiliate offer yet — add a campaign or tracked link for this topic.');
  if (verifiedCents > 0) why.push('Verified revenue is already attributed to this article.');
  else if (clicks30d > 0) why.push(`${clicks30d} real clicks in 30d — calibrate EPC or import revenue to value them.`);
  if ((seoScore ?? 0) < 60) why.push('SEO score below 60 caps ranking — optimize headings, coverage, and links first.');
  if (words < 1200) why.push(`Thin at ~${words} words — expand to 1200+ for competitive queries.`);
  if ((aiChecks?.score ?? 0) < 60) why.push('AI-citation signals weak — add FAQ + direct definitions.');

  return {
    articleId: a.id,
    title: a.title,
    seoScore,
    contentQuality,
    intentMatch,
    rankingPotential,
    aiVisibility: aiChecks?.score ?? null,
    citationPotential: aiChecks?.score ?? null,
    commercialIntent: commercial ? 85 : 30,
    monetizationScore,
    conversionPotential: commercial ? 70 : 35,
    total,
    why,
    isEstimate: true,
  };
}

export async function answerGrowthQuestion(userId: string, question: string): Promise<{ answer: string; actions: Array<{ label: string; tab: string; target?: string }> }> {
  const q = question.toLowerCase();
  const { items } = await detectGrowthOpportunities(userId, null);

  const top = (n: number) => items.slice(0, n);

  if (/(money|revenue|monetiz|affiliate|earn)/.test(q)) {
    const rev = await buildRevenueAnalytics(userId, 30);
    const best = rev.revenuePerArticle[0];
    return {
      answer: best
        ? `Your top click-driver is “${best.title}” (${best.clicks30d} clicks/30d, ${best.estimatedRevenue ?? 'no revenue basis yet'}). Highest-leverage move: monetize the commercial drafts with no matched offer, then refresh the top click-driver's CTA. Total: ${rev.affiliate.clicks30d} clicks/30d → ${rev.estimatedRevenue.range ?? 'not enough data for an estimate'}.`
        : `No affiliate clicks in 30d yet. ${rev.affiliate.trackedLinks} tracked links live. Fastest path to revenue: pick your strongest commercial draft, match one offer, add a product box + conclusion CTA, then publish.`,
      actions: [
        { label: 'Open monetization opportunities', tab: 'monetization' },
        { label: 'View revenue analytics', tab: 'revenue' },
      ],
    };
  }

  if (/(decay|drop|traffic.*down|declin|refresh|update)/.test(q)) {
    const rec = items.filter((i) => i.category === 'recovery').slice(0, 3);
    if (rec.length === 0) return { answer: 'No decay signals in your workspace right now. Keep publishing — freshness risk grows after ~90 days untouched', actions: [{ label: 'Open decay monitor', tab: 'decay' }] };
    return {
      answer: `Found ${rec.length} recovery opportunit${rec.length > 1 ? 'ies' : 'y'}. Highest impact: “${rec[0].title}” — ${rec[0].explanation} Start there: refresh facts/offers, tighten internal links, republish.`,
      actions: [{ label: 'Open recovery plan', tab: 'decay', target: rec[0].targetId ?? undefined }],
    };
  }

  if (/(competitor|attack|gap|beat)/.test(q)) {
    return {
      answer: 'Strongest attack path: (1) run Counterattack on one competitor domain, (2) execute the top commercial gap as a comparison article, (3) interlink it from 2–3 informational guides. That sequence turns a gap into ranking + revenue, not just a draft',
      actions: [{ label: 'Open counterattack', tab: 'competitors' }],
    };
  }

  if (/(ai|chatgpt|cit|geo|overview)/.test(q)) {
    const ai = items.filter((i) => i.category === 'ai-visibility').slice(0, 3);
    return {
      answer: ai.length > 0
        ? `${ai.length} pages have weak citation signals. Top fix: “${ai[0].title}” — ${ai[0].explanation} Add H2 direct answers + FAQ; cited pages are structured, fresh, and factual.`
        : 'No AI-visibility gaps flagged. Keep definitions + FAQ blocks on every commercial page.',
      actions: [{ label: 'Open AI visibility', tab: 'ai-visibility' }],
    };
  }

  if (/(today|next|do|priority|plan)/.test(q)) {
    const picks = top(3);
    if (picks.length === 0) return { answer: 'Nothing urgent. Generate your first article for a commercial keyword, connect a site, and publish — the engine will rank follow-ups from real data', actions: [{ label: 'Generate article', tab: 'generate-article' }] };
    return {
      answer: `Today's highest-value moves: 1) ${picks[0].title} — ${picks[0].recommendedAction} 2) ${picks[1]?.title ?? '—'} 3) ${picks[2]?.title ?? '—'} Start with #1; it has the best impact/effort ratio in your workspace.`,
      actions: picks.map((p) => ({ label: p.actionLabel, tab: 'opportunities' as string, target: p.targetId ?? undefined })),
    };
  }

  const picks = top(3);
  return {
    answer: picks.length > 0
      ? `I found ${items.length} opportunities. Highest value: “${picks[0].title}” — ${picks[0].explanation} Recommended: ${picks[0].recommendedAction}`
      : 'No strong signals yet — connect Search Console and publish 2–3 articles so the engine can rank real opportunities.',
    actions: [{ label: 'Open opportunities', tab: 'opportunities' }],
  };
}
