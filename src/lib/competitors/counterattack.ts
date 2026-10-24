/**
 * Evidence-backed counterattack plans (Phase 7).
 *
 * A plan is built ONLY from stored competitor insights + the user's real
 * data (GSC aggregates, articles, campaigns) via the deterministic gap
 * engine. AI (registry prompts, cached, validated) words summaries — it
 * never invents positions, traffic, or evidence.
 *
 * Plans materialize as GrowthOpportunity rows through the standard persist
 * pipeline (dedupe + lifecycle preserved). Actions are classified honestly:
 * executable actions deep-link into existing flows (or one-click execute
 * route actions) with all required params; everything else is manual.
 */

import prisma from '@/lib/prisma';
import { normalizeDomain } from './normalize';
import { createCompetitor } from './service';
import { buildGapsFromData, type CompetitorGapType } from './gaps';
import { persistDetectionResults, type RefreshSummary } from '@/lib/growth/opportunity-store';
import { isGeminiConfigured } from '@/lib/gemini';
import { cacheGet, cacheSet, hashKeyParts } from '@/lib/cache';
import { getPrompt } from '@/lib/ai/prompts';
import { requestStructuredOutput } from '@/lib/ai/structured';
import type { GrowthActionType, GrowthEffort } from '@/lib/growth/types';

export interface CounterattackAction {
  /** Stable key for UI rendering. */
  kind: string;
  label: string;
  executable: boolean;
  /** Where the dashboard should navigate (existing tabs only). */
  tab?: 'generate-article' | 'editor' | 'monetization' | 'opportunities' | 'content-strategy';
  /** sessionStorage handoff consumed by the target tab. */
  storage?: { key: string; value: string };
  /** One-click execute-route action (generate-meta, optimize-title, ...). */
  executeAction?: 'generate-meta' | 'optimize-title' | 'affiliate-match' | 'refresh-brief' | 'publish-check';
  articleId?: string;
  reason: string;
  effort: GrowthEffort;
}

export interface CounterattackGapView {
  type: CompetitorGapType;
  title: string;
  keyword: string;
  explanation: string;
  aiExplanation: string | null;
  aiWhatToCheck: string[];
  evidence: Record<string, string | number | null>;
  impact: number;
  actionType: GrowthActionType;
}

export interface CounterattackPlan {
  competitorId: string | null;
  domain: string;
  keyword: string | null;
  headline: string;
  summary: string;
  gaps: CounterattackGapView[];
  actions: CounterattackAction[];
  freshness: { newest: string | null; oldest: string | null; stale: boolean };
  opportunities: RefreshSummary;
  honestLimits: string[];
  aiPowered: boolean;
  // Legacy shape (previous heuristic endpoint) — preserved for compatibility.
  contentOpportunities: string[];
  commercialKeywords: string[];
  aiVisibilityGaps: string[];
  refreshes: string[];
  authorityMoves: string[];
}

async function aiCached<T>(key: string, compute: () => Promise<T>, fallback: T): Promise<{ data: T; aiPowered: boolean }> {
  if (!isGeminiConfigured()) return { data: fallback, aiPowered: false };
  const hit = await cacheGet<T>(key);
  if (hit) return { data: hit, aiPowered: true };
  try {
    const data = await compute();
    await cacheSet(key, data, 24 * 3600);
    return { data, aiPowered: true };
  } catch {
    return { data: fallback, aiPowered: false };
  }
}

function actionsForGap(gap: {
  type: CompetitorGapType;
  title: string;
  keyword: string;
  explanation: string;
  actionType: GrowthActionType;
  actionLabel: string;
  targetId: string | null;
  targetKind: string | null;
  supportingData: Record<string, string | number | null>;
}): CounterattackAction[] {
  const out: CounterattackAction[] = [];
  const articleId = gap.targetKind === 'article' && gap.targetId ? gap.targetId : null;

  const push = (a: CounterattackAction) => {
    if (!out.some((x) => x.kind === a.kind && x.articleId === a.articleId)) out.push(a);
  };

  if (gap.actionType === 'generate') {
    push({
      kind: `generate:${gap.keyword}`, label: `Create article for “${gap.keyword}”`, executable: true,
      tab: 'generate-article', storage: { key: 'pendingOpportunity', value: gap.keyword },
      reason: gap.explanation, effort: 'medium',
    });
  }
  if ((gap.actionType === 'refresh' || gap.actionType === 'optimize') && articleId) {
    push({
      kind: `refresh:${articleId}`, label: 'Open in editor & refresh', executable: true,
      tab: 'editor', articleId, reason: gap.explanation, effort: 'medium',
    });
  }
  if (gap.actionType === 'optimize' && articleId) {
    push({
      kind: `snippet:${articleId}`, label: 'Rewrite title & meta (one-click)', executable: true,
      executeAction: 'optimize-title', articleId, reason: gap.explanation, effort: 'low',
    });
  }
  if (gap.actionType === 'add-affiliate' && articleId) {
    push({
      kind: `monetize:${articleId}`, label: 'Match offer & preview placement', executable: true,
      tab: 'monetization', storage: { key: 'monetizeArticle', value: articleId },
      reason: gap.explanation, effort: 'medium',
    });
  }
  if (gap.actionType === 'analyze') {
    push({
      kind: `diagnose:${gap.keyword}`, label: 'Diagnose in opportunities queue', executable: true,
      tab: 'opportunities', reason: gap.explanation, effort: 'low',
    });
  }
  if (gap.actionType === 'fix') {
    push({
      kind: `fix:${gap.keyword}`, label: 'Review & fix', executable: true,
      tab: 'opportunities', reason: gap.explanation, effort: 'low',
    });
  }
  // Manual companions (honest: require human relationships/effort).
  if (gap.type === 'POSITION_GAP' || gap.type === 'KEYWORD_GAP') {
    push({
      kind: `cite:${gap.keyword}`, label: 'Earn citations from topical sources', executable: false,
      reason: 'Authority moves need human outreach — no automated link building exists in this product.',
      effort: 'high',
    });
  }
  return out;
}

export async function buildCounterattack(
  userId: string,
  input: { competitorId?: string; domain?: string; keyword?: string; persist?: boolean },
): Promise<CounterattackPlan> {
  // Resolve (or track, on explicit user action) the competitor.
  let competitor = input.competitorId
    ? await prisma.competitor.findFirst({ where: { id: input.competitorId, userId } })
    : null;
  if (!competitor && input.domain) {
    const domain = normalizeDomain(input.domain);
    if (!domain) throw Object.assign(new Error('Enter a valid public website domain.'), { statusCode: 400 });
    competitor = await prisma.competitor.findUnique({ where: { userId_domain: { userId, domain } } });
    if (!competitor) {
      const created = await createCompetitor(userId, { domain });
      competitor = await prisma.competitor.findUnique({ where: { id: created.id } });
    }
  }
  if (!competitor) throw Object.assign(new Error('Competitor not found'), { statusCode: 404 });

  const keywordFilter = (input.keyword || '').trim().toLowerCase() || null;
  const insights = await prisma.competitorInsight.findMany({
    where: {
      userId,
      competitorId: competitor.id,
      ...(keywordFilter ? { keyword: keywordFilter } : {}),
    },
    orderBy: [{ position: 'asc' }, { capturedAt: 'desc' }],
    take: 30,
  });

  // User context for gap computation (bounded reads).
  const [snapshots, articles, campaigns] = await Promise.all([
    prisma.gscSnapshot.findMany({
      where: { userId, ...(competitor.siteId ? { siteId: competitor.siteId } : {}), dimension: 'query' },
      select: { key: true, clicks: true, impressions: true, ctr: true, position: true, date: true },
      orderBy: { date: 'desc' },
      take: 5000,
    }),
    prisma.article.findMany({
      where: { userId, ...(competitor.siteId ? { siteId: competitor.siteId } : {}) },
      select: { id: true, title: true, targetKeyword: true, intent: true, content: true },
      take: 200,
    }),
    prisma.affiliateCampaign.findMany({
      where: { userId, isActive: true },
      select: { id: true, productName: true, name: true, network: true, country: true, targetAudience: true },
      take: 50,
    }),
  ]);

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
    userQueries.set(k, { position: a.wpos / a.impressions, clicks: a.clicks, impressions: a.impressions, ctr: a.clicks / a.impressions });
  }
  const userArticles = new Map<string, { id: string; title: string; intent: string; content: string }>();
  for (const a of articles) {
    if (!a.targetKeyword) continue;
    const k = a.targetKeyword.trim().toLowerCase();
    if (k && !userArticles.has(k)) {
      userArticles.set(k, { id: a.id, title: a.title, intent: a.intent, content: a.content ?? '' });
    }
  }

  const { buildGapsFromData } = await import('./gaps');
  const detected = buildGapsFromData({
    insights: insights.map((r) => ({
      competitorId: r.competitorId,
      domain: competitor.domain,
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
      id: c.id, productName: c.productName, campaignName: c.name, network: c.network, country: c.country, targetAudience: c.targetAudience,
    })),
  });

  // Persist through the standard pipeline (dedupe + lifecycle preserved).
  let opportunities: RefreshSummary = { created: 0, updated: 0, reactivated: 0, expired: 0, active: 0 };
  if (input.persist !== false && detected.length > 0) {
    const { persistDetectionResults } = await import('@/lib/growth/opportunity-store');
    opportunities = await persistDetectionResults(userId, competitor.siteId, detected);
  }

  // AI wording (cached, validated, evidence-only inputs) for the top gaps.
  let aiPowered = false;
  const explanations = new Map<string, { explanation: string; whatToCheck: string[] }>();
  if (detected.length > 0 && isGeminiConfigured()) {
    for (const g of detected.slice(0, 5)) {
      const gapType = typeof g.supportingData['gapType'] === 'string' ? (g.supportingData['gapType'] as string) : 'gap';
      const evidenceLines = [
        g.explanation,
        ...g.factors.map((f) => `${f.name}: ${f.value}/${f.max}`),
      ].slice(0, 8);
      const ck = `compev:explain:v1:${hashKeyParts(userId, gapType, g.targetId ?? g.supportingData['target'] ?? g.id)}`;
      const hit = await cacheGet<{ explanation: string; whatToCheck: string[] }>(ck);
      if (hit) {
        explanations.set(g.id, hit);
        aiPowered = true;
        continue;
      }
      try {
        const prompt = getPrompt('competitor-evidence-explanation', 'v1');
        const out = await requestStructuredOutput<{ explanation: string; whatToCheck: string[] }>(prompt, {
          gapType,
          evidence: evidenceLines,
        });
        explanations.set(g.id, out);
        aiPowered = true;
        await cacheSet(ck, out, 24 * 3600);
      } catch {
        // Per-gap fallback: deterministic explanation stands.
      }
    }
  }

  // Plan narrative (cached per competitor+keyword set).
  let headline = `Counterattack vs ${competitor.domain}`;
  let summary = detected.length === 0
    ? `No evidence-backed gaps found for ${competitor.domain} on the analyzed keywords. Track more keywords or refresh the analysis.`
    : `${detected.length} evidence-backed gap${detected.length > 1 ? 's' : ''} vs ${competitor.domain}. Start with “${detected[0].title}”.`;
  if (detected.length > 0 && isGeminiConfigured()) {
    try {
      const ck = `compplan:v1:${hashKeyParts(userId, competitor.id, keywordFilter ?? '', ...detected.slice(0, 8).map((g) => g.id))}`;
      const hit = await cacheGet<{ headline: string; summary: string; firstStep: string }>(ck);
      if (hit) {
        headline = hit.headline;
        summary = `${hit.summary} First step: ${hit.firstStep}`;
        aiPowered = true;
      } else {
        const prompt = getPrompt('counterattack-plan', 'v1');
        const out = await requestStructuredOutput<{ headline: string; summary: string; firstStep: string }>(prompt, {
          domain: competitor.domain,
          gaps: detected.slice(0, 8).map((g) => `${String(g.supportingData['gapType'] ?? 'gap')}: ${g.title} — ${g.explanation}`),
        });
        headline = out.headline;
        summary = `${out.summary} First step: ${out.firstStep}`;
        aiPowered = true;
        await cacheSet(ck, { headline: out.headline, summary: out.summary, firstStep: out.firstStep }, 24 * 3600);
      }
    } catch {
      // Deterministic headline/summary above stand.
    }
  }

  const gaps: CounterattackGapView[] = detected.map((g) => ({
    type: (typeof g.supportingData['gapType'] === 'string' ? (g.supportingData['gapType'] as CounterattackGapView['type']) : 'POSITION_GAP'),
    title: g.title,
    keyword: typeof g.supportingData['keyword'] === 'string'
      ? (g.supportingData['keyword'] as string)
      : (typeof g.supportingData['target'] === 'string' ? (g.supportingData['target'] as string) : ''),
    explanation: g.explanation,
    aiExplanation: explanations.get(g.id)?.explanation ?? null,
    aiWhatToCheck: explanations.get(g.id)?.whatToCheck ?? [],
    evidence: g.supportingData,
    impact: g.impact,
    actionType: g.actionType,
  }));

  const actions: CounterattackAction[] = [];
  for (const g of detected.slice(0, 8)) {
    const gapType = typeof g.supportingData['gapType'] === 'string'
      ? (g.supportingData['gapType'] as CounterattackGapView['type'])
      : 'POSITION_GAP';
    for (const a of actionsForGap({
      type: gapType,
      title: g.title,
      keyword: typeof g.supportingData['keyword'] === 'string'
        ? (g.supportingData['keyword'] as string)
        : (typeof g.supportingData['target'] === 'string' ? (g.supportingData['target'] as string) : ''),
      explanation: g.explanation,
      actionType: g.actionType,
      actionLabel: g.actionLabel,
      targetId: g.targetId,
      targetKind: g.targetKind,
      supportingData: g.supportingData,
    })) {
      if (!actions.some((x) => x.kind === a.kind)) actions.push(a);
    }
  }

  const captured = insights.map((r) => r.capturedAt.getTime()).filter(Number.isFinite);
  const newest = captured.length ? new Date(Math.max(...captured)) : null;
  const oldest = captured.length ? new Date(Math.min(...captured)) : null;
  const stale = !newest || Date.now() - newest.getTime() > 14 * 86_400_000;

  const honestLimits: string[] = [];
  if (insights.length === 0) honestLimits.push('No stored evidence for this competitor yet — run an analysis first.');
  if (userQueries.size === 0) honestLimits.push('No GSC query history — gaps are ranked without your position data.');
  if (stale) honestLimits.push('Evidence may be stale (older than 14 days) — re-run analysis before acting.');
  honestLimits.push('Competitor traffic is never estimated — only your measured GSC data is used.');

  // Legacy shape for the previous heuristic endpoint consumers.
  const byAction = (t: string) => detected.filter((g) => g.actionType === t).map((g) => g.title);
  return {
    competitorId: competitor.id,
    domain: competitor.domain,
    keyword: keywordFilter,
    headline,
    summary,
    gaps,
    actions: actions.slice(0, 12),
    freshness: { newest: newest?.toISOString() ?? null, oldest: oldest?.toISOString() ?? null, stale },
    opportunities,
    honestLimits,
    aiPowered,
    contentOpportunities: byAction('generate'),
    commercialKeywords: detected.filter((g) => g.category === 'monetization' || /commercial|best|vs/i.test(g.title)).map((g) => g.title),
    aiVisibilityGaps: ['Add FAQ + definitions to pages competing on these keywords (see AI Visibility).'],
    refreshes: byAction('refresh'),
    authorityMoves: ['Earn citations from topical sources — outreach is manual; no automated link building exists here.'],
  };
}
