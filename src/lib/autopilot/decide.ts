/**
 * Autopilot decision engine (Phase 9 §6–8).
 *
 * Deterministic filtering pipeline — NO LLM anywhere in this file:
 *
 *   GrowthOpportunity
 *   → valid status? → allowed category? → mappable action?
 *   → enough evidence? (re-validated against live rows, not stored text)
 *   → trust rules (Phase 8 trust levels, competitor recency, estimates)
 *   → risk allowed for level? → cooldown? → duplicate? → already done?
 *   → budget? → verdict: auto | approval | report | skip
 *
 * Priority ordering reuses the Phase 3 `priorityScore` plus capped,
 * documented business-signal bonuses (`select.ts`). The AI can never
 * override these controls — it only words explanations later.
 *
 * `buildRunPlan` performs ZERO mutations: dry-run and real runs share it.
 */

import { createHash } from 'node:crypto';
import prisma from '@/lib/prisma';
import type { GrowthCategory } from '@/lib/growth/types';
import {
  ACTION_RISK, ACTION_ROLLBACK, ACTION_EXECUTOR, matrixVerdict,
  type AutopilotActionKind,
} from './risk';
import { DEFAULTS, type AutopilotSitePolicy } from './policy';
import { effectivePriority, type BusinessSignals } from './select';
import { aggregateDaily, compareWindows } from '@/lib/gsc-trends';
import { matchPageToArticle } from '@/lib/growth/gsc-history';
import { buildAiReferralStats } from '@/lib/ai-visibility/referrers';
import { getSuggestions } from '@/lib/internal-links';
import { analyzeArticleMonetization } from '@/lib/monetization/analyze';

export type BlockReason =
  | 'INSUFFICIENT_EVIDENCE'
  | 'POLICY_BLOCKED'
  | 'RISK_TOO_HIGH'
  | 'COOLDOWN'
  | 'DUPLICATE'
  | 'DATA_STALE'
  | 'QUALITY_GATE_FAILED'
  | 'ENTITLEMENT_REQUIRED'
  | 'RATE_LIMIT'
  | 'EXECUTION_FAILED'
  | 'MANUAL_ONLY'
  | 'QUIET_HOURS'
  | 'UNSUPPORTED'
  | 'BUDGET_EXCEEDED'
  | 'CIRCUIT_OPEN'
  | 'ESTIMATED_EVIDENCE';

export type DecisionVerdict = 'auto' | 'approval' | 'report' | 'skip';

export interface AutopilotDecision {
  opportunityId: string;
  opportunityTitle: string;
  category: GrowthCategory;
  action: AutopilotActionKind;
  risk: 'SAFE' | 'LOW' | 'MEDIUM' | 'HIGH';
  verdict: DecisionVerdict;
  blockReason: BlockReason | null;
  /** Human-readable facts backing the decision (stored evidence only). */
  evidence: string[];
  expectedObjective: string;
  effort: string;
  rollback: string;
  effectivePriority: number;
  priorityBreakdown: Array<{ reason: string; points: number }>;
  /** Deterministic identity: same evidence → same key, forever. */
  execKey: string;
  fingerprint: string;
  /** Extra context for executors/approval payloads (ids, candidates). */
  context: Record<string, string | number | boolean | null>;
  deferred: boolean;
  /** Approval forced even though the matrix allows auto (estimates, stale-ish). */
  forcedApprovalNote: string | null;
}

export interface RunPlan {
  policy: AutopilotSitePolicy;
  decisions: AutopilotDecision[];
  counts: Record<DecisionVerdict | 'deferred', number>;
  evaluated: number;
}

interface OpenOpp {
  id: string;
  key: string;
  category: string;
  actionType: string;
  actionLabel: string;
  title: string;
  description: string;
  priorityScore: number;
  impact: number;
  confidence: string;
  effort: string;
  status: string;
  targetKind: string | null;
  targetId: string | null;
  payload: Record<string, unknown>;
  detectedAt: Date;
  lastSeenAt: Date;
}

const OPEN_STATUSES = ['NEW', 'SEEN', 'IN_PROGRESS'];

export function fingerprintOf(parts: Array<string | number | boolean | null | undefined>): string {
  return createHash('sha1')
    .update(parts.map((p) => String(p ?? '')).join('|'))
    .digest('hex')
    .slice(0, 12);
}

export function execKeyFor(oppId: string, action: AutopilotActionKind, targetKind: string | null, targetId: string | null, fingerprint: string): string {
  return `auto:v1:${oppId}:${action}:${targetKind ?? '-'}:${targetId ?? '-'}:${fingerprint}`;
}

interface ArticleRow {
  id: string;
  title: string;
  status: string;
  excerpt: string | null;
  content: string | null;
  targetKeyword: string | null;
  intent: string | null;
  updatedAt: Date;
  slug: string | null;
  publishedUrl: string | null;
  siteId: string | null;
}

function hasFaq(content: string): boolean {
  return /^#{1,4}\s+.*\b(faq|frequently asked|key takeaways|takeaways)\b/im.test(content);
}

/** Map one opportunity to an autopilot action using live evidence. */
function mapOpportunity(
  opp: OpenOpp,
  articles: Map<string, ArticleRow>,
): {
  action: AutopilotActionKind;
  targetKind: string | null;
  targetId: string | null;
  evidence: string[];
  fingerprintParts: Array<string | number | boolean | null>;
  context: AutopilotDecision['context'];
  forceApprovalNote: string | null;
} | { unsupported: BlockReason; detail: string } {
  const payload = opp.payload ?? {};
  const str = (v: unknown) => (typeof v === 'string' ? v : null);
  const articleId = str(payload['articleId']) ?? (opp.targetKind === 'article' ? opp.targetId : null);
  const article = articleId ? articles.get(articleId) ?? null : null;

  // ── Technical: missing meta → apply-metadata (re-validated live). ──
  if (opp.category === 'technical' && opp.actionType === 'optimize' && article) {
    if (!article.excerpt || article.excerpt.trim().length === 0) {
      return {
        action: 'apply-metadata', targetKind: 'article', targetId: article.id,
        evidence: ['Meta description is empty — snippet falls back to auto-extracted text.'],
        fingerprintParts: [article.updatedAt.getTime(), article.content?.length ?? 0, 'no-excerpt'],
        context: { articleId: article.id },
        forceApprovalNote: null,
      };
    }
    return {
      action: 'refresh-stale', targetKind: 'article', targetId: article.id,
      evidence: ['Excerpt now present — the missing-meta evidence is gone; opportunity should expire.'],
      fingerprintParts: [article.updatedAt.getTime(), 'excerpt-present'],
      context: { articleId: article.id, reason: 'evidence-gone' },
      forceApprovalNote: null,
    };
  }

  // ── AI visibility gaps (Phase 8: gapType + trustLevel in payload). ──
  if (opp.category === 'ai-visibility' && article) {
    const gapType = str(payload['gapType']);
    const content = article.content ?? '';
    if (!hasFaq(content)) {
      return {
        action: 'add-faq', targetKind: 'article', targetId: article.id,
        evidence: [`No FAQ/takeaways block detected${gapType ? ` (gap: ${gapType})` : ''}.`, 'Readiness evidence: structural, READINESS_SIGNAL.'],
        fingerprintParts: [article.updatedAt.getTime(), content.length, 'no-faq'],
        context: { articleId: article.id, gapType },
        forceApprovalNote: null,
      };
    }
    if (!/^#{1,4}\s+.*\bkey takeaways\b/im.test(content)) {
      return {
        action: 'add-takeaways', targetKind: 'article', targetId: article.id,
        evidence: ['FAQ present but no key-takeaways block detected.'],
        fingerprintParts: [article.updatedAt.getTime(), content.length, 'no-takeaways'],
        context: { articleId: article.id, gapType },
        forceApprovalNote: null,
      };
    }
    return {
      action: 'analyze', targetKind: 'article', targetId: article.id,
      evidence: ['FAQ + takeaways already present — gap evidence no longer holds; re-assess only.'],
      fingerprintParts: [article.updatedAt.getTime(), 'blocks-present'],
      context: { articleId: article.id },
      forceApprovalNote: null,
    };
  }

  // ── Monetization: add-affiliate → deterministic match, else human choice. ──
  if (opp.category === 'monetization' && opp.actionType === 'add-affiliate' && article) {
    return {
      action: 'apply-product-box', targetKind: 'article', targetId: article.id,
      evidence: ['Commercial-intent article with no matched affiliate offer (detector).', 'Campaign match is resolved at execution — weak matches stay manual.'],
      fingerprintParts: [article.updatedAt.getTime(), article.intent ?? 'none'],
      context: { articleId: article.id, needsMatch: true },
      forceApprovalNote: null,
    };
  }

  // ── Monetization fix (broken/unsafe links) → disable path when targeted. ──
  if (opp.category === 'monetization' && opp.actionType === 'fix') {
    const linkIds = Array.isArray(payload['linkIds'])
      ? (payload['linkIds'] as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 50)
      : [];
    const linkId = str(payload['linkId']);
    const ids = linkId ? [linkId, ...linkIds].slice(0, 50) : linkIds;
    if (ids.length > 0) {
      return {
        action: 'disable-broken-affiliate', targetKind: 'link', targetId: ids[0],
        evidence: [`${ids.length} flagged affiliate link(s) identified for deactivation.`],
        fingerprintParts: [ids.join(','), opp.lastSeenAt.getTime()],
        context: { linkIds: ids.join(','), count: ids.length },
        forceApprovalNote: null,
      };
    }
    return {
      action: 'analyze', targetKind: opp.targetKind, targetId: opp.targetId,
      evidence: ['Fix flagged but no concrete link target stored — analysis only.'],
      fingerprintParts: [opp.lastSeenAt.getTime(), 'no-target'],
      context: {},
      forceApprovalNote: null,
    };
  }

  // ── Drafts → publish proposal (never auto). ──
  if (opp.actionType === 'publish' && article) {
    return {
      action: 'publish', targetKind: 'article', targetId: article.id,
      evidence: [`Draft “${article.title.slice(0, 60)}” earns nothing until published.`, 'Publishing is HIGH risk — human approval always required.'],
      fingerprintParts: [article.updatedAt.getTime(), article.content?.length ?? 0],
      context: { articleId: article.id },
      forceApprovalNote: null,
    };
  }

  // ── Recovery / weak-SEO / snippet items → refresh proposal or analyze. ──
  if (
    (opp.category === 'recovery' && (opp.actionType === 'refresh' || opp.actionType === 'analyze')) ||
    (opp.category === 'seo' && opp.actionType === 'optimize' && article) ||
    (opp.category === 'seo' && opp.actionType === 'refresh')
  ) {
    return {
      action: 'refresh-article', targetKind: 'article', targetId: article?.id ?? opp.targetId,
      evidence: [opp.description.slice(0, 200) || opp.title],
      fingerprintParts: [article?.updatedAt.getTime() ?? opp.lastSeenAt.getTime()],
      context: { articleId: article?.id ?? null },
      forceApprovalNote: null,
    };
  }

  // ── Competitor counterattack → analyze only (never auto-aggressive). ──
  if (opp.category === 'competitor') {
    return {
      action: 'analyze', targetKind: opp.targetKind, targetId: opp.targetId,
      evidence: ['Competitor moves are analysis-only: proposals stay human-reviewed, campaigns never auto-launch.'],
      fingerprintParts: [opp.lastSeenAt.getTime()],
      context: {},
      forceApprovalNote: null,
    };
  }

  // ── Keyword-level / estimate-only items (center, quick-wins) → analyze. ──
  if (opp.actionType === 'analyze' || opp.actionType === 'generate' || opp.actionType === 'counterattack' || !articleId) {
    if (opp.actionType === 'generate' && opp.targetKind === 'article') {
      return {
        action: 'refresh-article', targetKind: opp.targetKind, targetId: opp.targetId,
        evidence: [opp.description.slice(0, 200) || opp.title],
        fingerprintParts: [opp.lastSeenAt.getTime()],
        context: {},
        forceApprovalNote: null,
      };
    }
    if (opp.actionType === 'analyze' || opp.actionType === 'counterattack' || !articleId) {
      return {
        action: 'analyze', targetKind: opp.targetKind, targetId: opp.targetId,
        evidence: [opp.description.slice(0, 200) || opp.title],
        fingerprintParts: [opp.lastSeenAt.getTime()],
        context: {},
        forceApprovalNote: null,
      };
    }
  }

  return { unsupported: 'UNSUPPORTED', detail: `No autopilot action mapped for ${opp.category}/${opp.actionType}.` };
}

export async function buildRunPlan(
  userId: string,
  policy: AutopilotSitePolicy,
  opts: { limit?: number } = {},
): Promise<RunPlan> {
  const decisions: AutopilotDecision[] = [];
  const counts: RunPlan['counts'] = { auto: 0, approval: 0, report: 0, skip: 0, deferred: 0 };

  const push = (d: AutopilotDecision) => {
    decisions.push(d);
    counts[d.verdict]++;
    if (d.deferred) counts.deferred++;
  };
  const skip = (
    opp: OpenOpp, action: AutopilotActionKind, blockReason: BlockReason, note: string,
    context: AutopilotDecision['context'] = {},
  ) => {
    const fingerprint = fingerprintOf([opp.id, action, 'skip']);
    push({
      opportunityId: opp.id, opportunityTitle: opp.title, category: opp.category as GrowthCategory,
      action, risk: ACTION_RISK[action], verdict: 'skip', blockReason,
      evidence: [note], expectedObjective: opp.title, effort: opp.effort,
      rollback: ACTION_ROLLBACK[action], effectivePriority: opp.priorityScore, priorityBreakdown: [],
      execKey: execKeyFor(opp.id, action, opp.targetKind, opp.targetId, fingerprint),
      fingerprint, context, deferred: false, forcedApprovalNote: null,
    });
  };

  // ── Load open opportunities (allowed categories, freshest evidence first). ──
  const opps = (await prisma.growthOpportunity.findMany({
    where: {
      userId,
      OR: [{ siteId: policy.siteId }, { siteId: null }],
      category: { in: policy.allowCategories },
      status: { in: OPEN_STATUSES },
    },
    orderBy: [{ priorityScore: 'desc' }, { lastSeenAt: 'desc' }],
    take: opts.limit ?? 50,
    select: {
      id: true, key: true, category: true, actionType: true,
      title: true, description: true, priorityScore: true, impact: true,
      confidence: true, effort: true, status: true, targetKind: true, targetId: true,
      payload: true, detectedAt: true, lastSeenAt: true,
    },
  })) as unknown as OpenOpp[];

  if (opps.length === 0) {
    return { policy, decisions, counts, evaluated: 0 };
  }

  // ── Shared evidence (bounded queries). ──
  const articleIds = [...new Set(opps.map((o) => {
    const p = (o.payload ?? {}) as Record<string, unknown>;
    const a = typeof p['articleId'] === 'string' ? p['articleId'] as string : null;
    return o.targetKind === 'article' ? o.targetId : a;
  }).filter((x): x is string => !!x))];

  const articleRows = articleIds.length > 0
    ? await prisma.article.findMany({
      where: { id: { in: articleIds }, userId },
      select: {
        id: true, title: true, status: true, excerpt: true, content: true,
        targetKeyword: true, intent: true, updatedAt: true, slug: true,
        publishedUrl: true, siteId: true,
      },
    })
    : [];
  const articles = new Map(articleRows.map((a) => [a.id, a as ArticleRow]));

  // Verified revenue per article (90d) — priority signal only.
  const since90 = new Date(Date.now() - 90 * 86_400_000);
  const revenueRows = articleIds.length > 0
    ? await prisma.revenueEvent.findMany({
      where: { userId, articleId: { in: articleIds }, occurredAt: { gte: since90 } },
      select: { articleId: true, amountCents: true },
      take: 5000,
    })
    : [];
  const verifiedByArticle = new Map<string, number>();
  for (const r of revenueRows) {
    if (!r.articleId) continue;
    verifiedByArticle.set(r.articleId, (verifiedByArticle.get(r.articleId) ?? 0) + r.amountCents);
  }

  // Observed AI-referrer clicks per article (90d).
  const clickRows = articleIds.length > 0
    ? await prisma.affiliateClick.findMany({
      where: { userId, articleId: { in: articleIds }, createdAt: { gte: since90 } },
      select: { referrer: true, articleId: true, campaignId: true },
      take: 20000,
    })
    : [];
  const referralStats = buildAiReferralStats(
    clickRows.map((c) => ({ referrer: c.referrer, articleId: c.articleId, campaignId: c.campaignId })),
    [],
  );
  const aiClicksByArticle = new Map<string, number>();
  for (const s of referralStats.bySource) {
    for (const aid of s.articleIds) {
      aiClicksByArticle.set(aid, (aiClicksByArticle.get(aid) ?? 0) + 1);
    }
  }

  // GSC click change per article (stored snapshots only).
  const gscChangeByArticle = new Map<string, number>();
  try {
    const sites = await prisma.connectedSite.findMany({ where: { userId }, select: { id: true, url: true } });
    const siteUrl = sites.find((s) => s.id === policy.siteId)?.url ?? '';
    if (siteUrl) {
      const since56 = new Date(Date.now() - 55 * 86_400_000);
      const snaps = await prisma.gscSnapshot.findMany({
        where: { userId, siteId: policy.siteId, dimension: 'page', windowDays: 1, date: { gte: since56 } },
        select: { key: true, date: true, clicks: true, impressions: true, ctr: true, position: true },
        take: 20000,
      });
      const refs = articleRows.map((a) => ({ id: a.id, slug: a.slug, publishedUrl: a.publishedUrl }));
      const byArticle = new Map<string, typeof snaps>();
      for (const s of snaps) {
        const aid = matchPageToArticle(s.key, siteUrl, refs);
        if (!aid) continue;
        const list = byArticle.get(aid) ?? [];
        list.push(s);
        byArticle.set(aid, list);
      }
      for (const [aid, rows] of byArticle) {
        const sorted = rows.sort((a, b) => a.date.getTime() - b.date.getTime());
        if (sorted.length < 8) continue;
        const half = Math.floor(sorted.length / 2);
        const cur = aggregateDaily(sorted.slice(half).map((r) => ({ clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position })));
        const prev = aggregateDaily(sorted.slice(0, half).map((r) => ({ clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position })));
        const cmp = compareWindows(cur, prev);
        if (cmp.clicksChangePct !== null) gscChangeByArticle.set(aid, cmp.clicksChangePct);
      }
    }
  } catch { /* GSC enrichment is best-effort; priority still works without it */ }

  // ── Cool / duplicate / done state (bounded). ──
  const weekAgo = new Date(Date.now() - DEFAULTS.cooldownDaysSameAction * 86_400_000);
  const recentExec = await prisma.opportunityAction.findMany({
    where: { userId, action: 'EXECUTE', createdAt: { gte: weekAgo } },
    select: { opportunityId: true, result: true, createdAt: true },
    take: 500,
  });
  const oppTarget = new Map(opps.map((o) => [o.id, o.targetId]));

  const pendingRows = await prisma.agentActivity.findMany({
    where: { userId, siteId: policy.siteId, status: 'pending_approval' },
    select: { payload: true },
    take: 200,
  });
  const pendingKeys = new Set<string>();
  for (const r of pendingRows) {
    const p = (r.payload ?? {}) as Record<string, unknown>;
    if (typeof p['opportunityId'] === 'string' && typeof p['autopilotAction'] === 'string') {
      pendingKeys.add(`${p['opportunityId']}:${p['autopilotAction']}`);
    }
  }

  const runningRows = await prisma.agentActivity.findMany({
    where: {
      userId, siteId: policy.siteId, status: 'running',
      action: { startsWith: 'autopilot-exec:' },
      createdAt: { gte: new Date(Date.now() - 60 * 60_000) },
    },
    select: { payload: true },
    take: 50,
  });
  const runningKeys = new Set<string>();
  for (const r of runningRows) {
    const p = (r.payload ?? {}) as Record<string, unknown>;
    if (typeof p['opportunityId'] === 'string' && typeof p['autopilotAction'] === 'string') {
      runningKeys.add(`${p['opportunityId']}:${p['autopilotAction']}`);
    }
  }

  // Bounded decide-time enrichment budgets (expensive per-article analysis).
  let monetAnalyzed = 0;
  let linkEnriched = 0;

  // ── Per-opportunity pipeline. ──
  for (const opp of opps) {
    // 1. Stale evidence?
    const staleDays = (Date.now() - opp.lastSeenAt.getTime()) / 86_400_000;
    if (staleDays > DEFAULTS.evidenceStaleDays) {
      skip(opp, 'analyze', 'DATA_STALE', `Last seen ${Math.round(staleDays)}d ago — re-detection must refresh evidence first.`);
      continue;
    }

    // 2. Map to an action (live evidence).
    const mapped = mapOpportunity(opp, articles);
    if ('unsupported' in mapped) {
      skip(opp, 'analyze', mapped.unsupported, mapped.detail);
      continue;
    }
    let { action, targetKind, targetId, evidence, fingerprintParts, context } = mapped;
    let forceApprovalNote = mapped.forceApprovalNote;

    // 2b. Enrichment (bounded, deterministic): resolve concrete link targets
    // and offer matches now, so execution never has to guess.
    if (action === 'apply-product-box' && targetKind === 'article' && targetId && monetAnalyzed < 5) {
      monetAnalyzed++;
      try {
        const analysis = await analyzeArticleMonetization(userId, targetId);
        if (!analysis || analysis.matches.length === 0) {
          skip(opp, action, 'INSUFFICIENT_EVIDENCE', 'No matched affiliate offer — add a campaign first, then re-detect.', context);
          continue;
        }
        const [top, second] = analysis.matches;
        const margin = second ? top.relevance - second.relevance : 100;
        if (top.campaignId && top.relevance >= 40 && margin >= 15) {
          context = { ...context, campaignId: top.campaignId, relevance: top.relevance };
          fingerprintParts = [...fingerprintParts, top.campaignId, top.relevance];
          evidence = [...evidence, `Clear offer match: ${top.productName} (relevance ${top.relevance}, margin +${margin}).`];
          if (analysis.density.flags.length > 0) {
            forceApprovalNote = `Page already carries affiliate density flags (${analysis.density.flags.join(', ')}) — human should confirm placement.`;
          }
        } else {
          // Ambiguous — downgrade to a SAFE CTA draft listing the candidates.
          const names = analysis.matches.slice(0, 3).map((m) => `${m.productName} (${m.relevance})`).join('; ');
          action = 'draft-cta';
          targetKind = 'article';
          context = { ...context, candidates: names };
          fingerprintParts = [...fingerprintParts, 'ambiguous', names];
          evidence = [...evidence, `No single clear offer (best: ${names}) — drafting options instead of inserting.`];
        }
      } catch {
        skip(opp, action, 'INSUFFICIENT_EVIDENCE', 'Offer analysis failed — cannot resolve a safe product match.', context);
        continue;
      }
    }
    if (action === 'refresh-article' && opp.category === 'seo' && opp.actionType === 'optimize' && targetKind === 'article' && targetId && linkEnriched < 5) {
      linkEnriched++;
      try {
        const sugg = await getSuggestions(userId, targetId);
        const best = sugg.suggestions.filter((s) => s.relevance >= 55 && !s.alreadyLinked)[0];
        if (best) {
          action = 'add-internal-link';
          context = { ...context, articleId: targetId, path: best.targetPath, linkTitle: best.targetTitle };
          fingerprintParts = [...fingerprintParts, best.targetPath];
          evidence = [...evidence, `Reviewed internal-link target: ${best.targetTitle} (relevance ${best.relevance}).`];
        }
      } catch { /* enrichment failure keeps the refresh proposal */ }
    }

    const risk = ACTION_RISK[action];
    const fingerprint = fingerprintOf([opp.id, action, targetKind, targetId, ...fingerprintParts]);
    const execKey = execKeyFor(opp.id, action, targetKind, targetId, fingerprint);

    // 3. Trust rules (Phase 8 + estimates + competitor recency).
    const payload = (opp.payload ?? {}) as Record<string, unknown>;
    const trustLevel = typeof payload['trustLevel'] === 'string' ? payload['trustLevel'] as string : null;
    const isEstimate = payload['isEstimate'] === true;
    if ((trustLevel === 'ESTIMATED' || isEstimate) && (risk === 'MEDIUM' || risk === 'HIGH')) {
      forceApprovalNote = 'Estimate-backed evidence — high-impact changes stay human-approved.';
    }
    const capturedAt = typeof payload['competitorCapturedAt'] === 'string' ? payload['competitorCapturedAt'] : null;
    if (opp.category === 'competitor' && capturedAt) {
      const ageDays = (Date.now() - new Date(capturedAt).getTime()) / 86_400_000;
      if (ageDays > 30) {
        forceApprovalNote = `Competitor evidence is ${Math.round(ageDays)}d old — re-verify before acting.`;
      }
    }

    // 4. Policy: blocked action?
    if (policy.blockedActions.includes(action)) {
      skip(opp, action, 'POLICY_BLOCKED', `Action “${action}” is blocked for this site by explicit configuration.`, context);
      continue;
    }

    // 5. Matrix verdict for the site level.
    const granted = policy.autoActions.includes(action);
    const matrix = matrixVerdict(action, policy.level, granted);
    if (matrix === 'never') {
      if (action === 'delete-content') {
        // Delete is proposable at assisted/smart only — never in growth-auto.
        if (policy.level >= 1 && policy.level <= 2) {
          // fall through to approval below
        } else {
          skip(opp, action, 'RISK_TOO_HIGH', 'Delete-content can never be queued by full autopilot — delete manually as the owner.', context);
          continue;
        }
      } else if (action === 'publish') {
        // Publish always routes through approval (never auto) — fall through.
      } else {
        skip(opp, action, 'RISK_TOO_HIGH', `Risk ${risk} can never run automatically.`, context);
        continue;
      }
    }
    if (policy.requireApproval.includes(action)) {
      forceApprovalNote = forceApprovalNote ?? 'Site policy forces human approval for this action.';
    }

    // 6. Cooldown: same article + same action within 7d?
    if (targetKind === 'article' && targetId) {
      const cooled = recentExec.some((e) => {
        if (oppTarget.get(e.opportunityId) !== targetId) return false;
        const res = (e.result ?? {}) as Record<string, unknown>;
        return res['autopilotAction'] === action;
      });
      if (cooled) {
        skip(opp, action, 'COOLDOWN', `Same article + same action executed within ${DEFAULTS.cooldownDaysSameAction}d — cooling down.`, context);
        continue;
      }
    }

    // 7. Duplicate: already queued or running?
    const dupKey = `${opp.id}:${action}`;
    if (pendingKeys.has(dupKey)) {
      skip(opp, action, 'DUPLICATE', 'An identical approval request is already pending.', context);
      continue;
    }
    if (runningKeys.has(dupKey)) {
      skip(opp, action, 'DUPLICATE', 'The same action is already running.', context);
      continue;
    }

    // 8. Already done for this exact evidence? (permanent claim check)
    const done = await prisma.processedEvent.findUnique({
      where: { eventId: execKey },
      select: { eventId: true },
    });
    if (done) {
      skip(opp, action, 'DUPLICATE', 'This exact action already succeeded for the current evidence — it will re-qualify when the evidence changes.', context);
      continue;
    }

    // 9. Priority (Phase 3 base + capped business bonuses).
    const targetArticleId = targetKind === 'article' ? targetId : null;
    const targetArticle = targetArticleId ? articles.get(targetArticleId) ?? null : null;
    const competitorOvertakeRecent =
      !!capturedAt && (Date.now() - new Date(capturedAt).getTime()) / 86_400_000 <= 30 &&
      (opp.category === 'competitor' || !!payload['competitor']);
    const signals: BusinessSignals = {
      verifiedCents90d: targetArticleId ? verifiedByArticle.get(targetArticleId) ?? 0 : 0,
      gscClickChangePct: targetArticleId ? gscChangeByArticle.get(targetArticleId) ?? null : null,
      competitorOvertakeRecent,
      observedAiClicks: targetArticleId ? aiClicksByArticle.get(targetArticleId) ?? 0 : 0,
      commercialIntent: targetArticle?.intent === 'commercial' || targetArticle?.intent === 'transactional',
      highValueAiGap:
        opp.category === 'ai-visibility' &&
        ((targetArticleId ? verifiedByArticle.get(targetArticleId) ?? 0 : 0) > 0 ||
          (targetArticleId ? gscChangeByArticle.has(targetArticleId) : false)),
    };
    const prio = effectivePriority(opp.priorityScore, signals);

    // 10. Verdict.
    let verdict: DecisionVerdict;
    if (policy.level === 0) {
      verdict = 'report';
    } else if (matrix === 'never' || forceApprovalNote) {
      verdict = policy.level >= 1 ? 'approval' : 'report';
    } else if (matrix === 'approval') {
      verdict = 'approval';
    } else {
      verdict = 'auto';
    }
    // Proposal-only actions can never be 'auto' (matrix never returns auto
    // for HIGH, but MEDIUM proposals could be granted — belt and braces).
    if (verdict === 'auto' && ACTION_EXECUTOR[action] === 'proposal') verdict = 'approval';

    push({
      opportunityId: opp.id,
      opportunityTitle: opp.title,
      category: opp.category as GrowthCategory,
      action,
      risk,
      verdict,
      blockReason: null,
      evidence: [...evidence, ...prio.bonuses.map((b) => `Priority +${b.points}: ${b.reason}.`)],
      expectedObjective: opp.description.slice(0, 240) || opp.title,
      effort: opp.effort,
      rollback: ACTION_ROLLBACK[action],
      effectivePriority: prio.effective,
      priorityBreakdown: prio.bonuses,
      execKey,
      fingerprint,
      context,
      deferred: false,
      forcedApprovalNote: forceApprovalNote,
    });
  }

  // Highest effective priority first.
  decisions.sort((a, b) => b.effectivePriority - a.effectivePriority);

  return { policy, decisions, counts, evaluated: opps.length };
}
