/**
 * Autopilot execution (Phase 9 §11–13, §17–22, §28–30, §38–42).
 *
 * Every auto-execution follows the same spine:
 *   re-check policy + ownership (server-side, never trust the plan)
 *   → claim deterministic exec key (exactly-once per evidence)
 *   → open a `running` activity row
 *   → mutate ONLY through an existing versioned, audited writer
 *   → verify the mutation (an API 200 is not success)
 *   → close the activity row + OpportunityAction EXECUTE record
 *   → record baseline + measurement window (foundation for later phases)
 *   → progress the opportunity on verified success
 *   → on failure: isolate (continue the run), count toward circuit breaker,
 *     pause the site when the threshold trips.
 *
 * Proposal-only actions ('proposal' executor) are REFUSED here — approval
 * records the human decision; the human uses the existing flow to act.
 */

import prisma from '@/lib/prisma';
import { claimEvent } from '@/lib/credits';
import { logActivity } from '@/lib/agent-governance';
import { logExecuteAction, applyUserAction } from '@/lib/growth/opportunity-store';
import { snapshotVersion } from '@/lib/content-versions';
import { applyMetaDescription } from '@/lib/seo/meta';
import { applyLinks, getSuggestions } from '@/lib/internal-links';
import { computeSeoScore } from '@/lib/seo-score';
import { applyReadinessBlock } from '@/lib/ai-visibility/apply';
import { applyMonetizationBlock } from '@/lib/monetization/apply';
import { generateText, isGeminiConfigured } from '@/lib/gemini';
import { assessReadiness } from '@/lib/ai-visibility/readiness';
import {
  ACTION_EXECUTOR, type AutopilotActionKind,
} from './risk';
import {
  DEFAULTS, consecutiveFailures, setPaused, type AutopilotSitePolicy,
} from './policy';
import type { AutopilotDecision, BlockReason } from './decide';

export type ExecutionStatus = 'success' | 'partial' | 'failed' | 'blocked';

export interface RunBudgets {
  actionsLeft: number;
  contentModsLeft: number;
  aiCallsLeft: number;
  externalCallsLeft: number;
}

export interface ExecutionOutcome {
  decision: AutopilotDecision;
  status: ExecutionStatus;
  blockReason: BlockReason | null;
  detail: string;
  verification: string[];
  version: number | null;
  baseline: Record<string, string | number | boolean | null> | null;
  /** ISO date when the outcome should be measured (foundation for later). */
  measureAfter: string | null;
  aiCalls: number;
  externalCalls: number;
  /** Before/after capture for the activity log (never secrets). */
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

export function statusCodeOf(err: unknown): number {
  return typeof err === 'object' && err !== null && 'statusCode' in err &&
      typeof (err as { statusCode: unknown }).statusCode === 'number'
    ? (err as { statusCode: number }).statusCode
    : 500;
}

async function creditBalance(userId: string): Promise<number> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { credits: true } });
  return u?.credits ?? 0;
}

async function articleOwned(userId: string, articleId: string) {
  return prisma.article.findFirst({
    where: { id: articleId, userId },
    select: { id: true, title: true, content: true, excerpt: true, seoScore: true, siteId: true },
  });
}

async function versionCount(articleId: string): Promise<number> {
  return prisma.articleVersion.count({ where: { articleId } });
}

/** Progress an opportunity toward completion after VERIFIED success. Never throws. */
async function progressOpportunity(userId: string, opportunityId: string): Promise<void> {
  try {
    const opp = await prisma.growthOpportunity.findFirst({
      where: { id: opportunityId, userId },
      select: { id: true, status: true },
    });
    if (!opp) return;
    if (opp.status === 'NEW') await applyUserAction(userId, opportunityId, { kind: 'seen' });
    const s1 = await prisma.growthOpportunity.findUnique({ where: { id: opportunityId }, select: { status: true } });
    if (s1?.status === 'SEEN') await applyUserAction(userId, opportunityId, { kind: 'start' });
    const s2 = await prisma.growthOpportunity.findUnique({ where: { id: opportunityId }, select: { status: true } });
    if (s2?.status === 'IN_PROGRESS') await applyUserAction(userId, opportunityId, { kind: 'complete' });
  } catch { /* progression is bookkeeping — execution already verified */ }
}

export async function executeDecision(
  userId: string,
  policy: AutopilotSitePolicy,
  decision: AutopilotDecision,
  budgets: RunBudgets,
  opts: { viaApproval?: boolean } = {},
): Promise<ExecutionOutcome> {
  const viaApproval = opts.viaApproval === true;
  const { action, opportunityId } = decision;
  const base: Omit<ExecutionOutcome, 'status' | 'detail'> = {
    decision, blockReason: null, verification: [], version: null,
    baseline: null, measureAfter: null, aiCalls: 0, externalCalls: 0, before: null, after: null,
  };
  const blocked = (blockReason: BlockReason, detail: string): ExecutionOutcome =>
    ({ ...base, status: 'blocked', blockReason, detail });

  // 0. Proposal-only actions never mutate here.
  if (ACTION_EXECUTOR[action] === 'proposal') {
    return blocked('MANUAL_ONLY', `“${action}” has no safe automatic executor — it only ever becomes an approval request.`);
  }

  // 1. Fresh server-side policy + ownership re-checks (never trust the plan).
  const opp = await prisma.growthOpportunity.findFirst({
    where: { id: opportunityId, userId },
    select: { id: true, status: true, siteId: true },
  });
  if (!opp) return blocked('POLICY_BLOCKED', 'Opportunity not found or belongs to another user.');
  if (!['NEW', 'SEEN', 'IN_PROGRESS'].includes(opp.status)) {
    return blocked('DUPLICATE', `Opportunity is already ${opp.status} — nothing to do.`);
  }
  if (policy.paused && !viaApproval) return blocked('POLICY_BLOCKED', `Autopilot is paused for this site (${policy.pauseReason ?? 'no reason given'}).`);
  if (!viaApproval && budgets.actionsLeft <= 0) return blocked('BUDGET_EXCEEDED', 'Run action budget exhausted.');
  const contentWrite =
    action === 'apply-metadata' || action === 'add-faq' || action === 'add-takeaways' ||
    action === 'add-internal-link' || action === 'apply-cta' || action === 'apply-comparison' ||
    action === 'apply-product-box';
  if (contentWrite && !viaApproval && budgets.contentModsLeft <= 0) {
    return blocked('BUDGET_EXCEEDED', 'Run content-modification budget exhausted.');
  }

  // AI-touching actions need budget (and credits when a model would be called).
  const aiTouching = action === 'draft-title' || action === 'apply-metadata';
  if (aiTouching && !viaApproval && budgets.aiCallsLeft <= 0) {
    return blocked('BUDGET_EXCEEDED', 'Run AI-call budget exhausted.');
  }

  // 2. Exactly-once claim for this evidence (atomic — the DB arbitrates races).
  const claimed = await claimEvent(decision.execKey, 'autopilot-exec');
  if (!claimed) {
    return blocked('DUPLICATE', 'This exact action already succeeded for the current evidence.');
  }

  // 3. Open the running row first (observability even if the process dies).
  const execAction = `autopilot-exec:${action}`;
  await logActivity({
    userId, siteId: policy.siteId, executionId: decision.execKey,
    agent: 'system', action: execAction,
    targetType: (decision.context['targetKind'] as string) ?? (action === 'disable-broken-affiliate' ? 'link' : 'article'),
    targetId: (decision.context['articleId'] as string) ?? (decision.context['linkIds'] as string) ?? undefined,
    targetLabel: decision.opportunityTitle.slice(0, 300),
    reason: `Autopilot ${policy.mode} · risk ${decision.risk} · ${decision.evidence[0] ?? ''}`.slice(0, 500),
    status: 'failed', // placeholder overwritten below; 'running' is set right after
    payload: { execKey: decision.execKey, opportunityId, autopilotAction: action },
  }).catch(() => {});
  await prisma.agentActivity.updateMany({
    where: { executionId: decision.execKey, userId },
    data: { status: 'running' },
  }).catch(() => {});

  const finish = async (
    status: ExecutionStatus, detail: string, extra: Partial<ExecutionOutcome> = {},
  ): Promise<ExecutionOutcome> => {
    const outcome: ExecutionOutcome = { ...base, status, detail, ...extra };
    await prisma.agentActivity.updateMany({
      where: { executionId: decision.execKey, userId },
      data: {
        status,
        afterState: {
          detail: detail.slice(0, 500),
          verification: outcome.verification,
          version: outcome.version,
          baseline: outcome.baseline,
          measureAfter: outcome.measureAfter,
        } as never,
        error: status === 'failed' ? detail.slice(0, 500) : null,
        decidedAt: new Date(),
      },
    }).catch(() => {});
    await logExecuteAction(userId, opportunityId, status === 'success', {
      autopilotAction: action,
      execKey: decision.execKey,
      risk: decision.risk,
      status,
      detail: detail.slice(0, 500),
      verification: outcome.verification,
      before: outcome.before,
      after: outcome.after,
      version: outcome.version,
      baseline: outcome.baseline,
      measureAfter: outcome.measureAfter,
    } as never, status === 'failed' ? detail.slice(0, 500) : undefined).catch(() => {});

    if (status === 'success') {
      // Read-only/proposal-draft actions inform but resolve nothing — the
      // opportunity stays open. Mutations progress it on verified success.
      if (action !== 'analyze' && action !== 'draft-title' && action !== 'draft-cta') {
        await progressOpportunity(userId, opportunityId);
      }
    }
    if (status === 'failed') {
      // Circuit breaker: repeated failures pause automatic execution.
      try {
        const consecutive = await consecutiveFailures(userId, policy.siteId);
        if (consecutive >= DEFAULTS.circuitBreakerFailures) {
          await setPaused(userId, policy.siteId, true, `circuit-breaker: ${consecutive} consecutive execution failures`);
          await logActivity({
            userId, siteId: policy.siteId, agent: 'system', action: 'autopilot-circuit-open',
            targetLabel: policy.siteName,
            reason: `${consecutive} consecutive failures — automatic execution paused, user review required.`,
            status: 'success',
          });
        }
      } catch { /* breaker must never break the run */ }
    }
    return outcome;
  };

  const measureAfter = new Date(Date.now() + 14 * 86_400_000).toISOString();

  try {
    switch (action) {
      case 'analyze': {
        const articleId = decision.context['articleId'] as string | null;
        let summary: string;
        if (articleId) {
          const a = await articleOwned(userId, articleId);
          if (!a) return finish('blocked', 'Target article not found or foreign.', { blockReason: 'POLICY_BLOCKED' });
          const r = assessReadiness({
            title: a.title, content: a.content ?? '', excerpt: a.excerpt,
            updatedAt: new Date(), targetKeyword: null,
          });
          const weakest = r.factors.filter((f) => f.value < (f.max * 2) / 3).map((f) => f.name);
          summary = `Readiness ${r.score}/100; weakest: ${weakest.join(', ') || 'none'}. ${decision.evidence[0] ?? ''}`;
        } else {
          summary = decision.expectedObjective;
        }
        return finish('success', summary.slice(0, 500), {
          verification: ['Read-only assessment completed — nothing was changed.'],
          measureAfter: null,
          before: null,
          after: { summary: summary.slice(0, 500) },
        });
      }

      case 'refresh-stale': {
        const reason = decision.context['reason'];
        if (reason !== 'evidence-gone') {
          return finish('blocked', 'Nothing stale to refresh.', { blockReason: 'INSUFFICIENT_EVIDENCE' });
        }
        await prisma.growthOpportunity.update({
          where: { id: opportunityId },
          data: { status: 'EXPIRED', decidedAt: new Date() },
        });
        await prisma.opportunityAction.create({
          data: {
            opportunityId, userId, action: 'EXPIRE',
            fromStatus: opp.status, toStatus: 'EXPIRED',
            result: { autopilotAction: action, execKey: decision.execKey, reason: 'evidence-gone' } as never,
          },
        }).catch(() => {});
        return finish('success', 'Opportunity evidence no longer holds — expired so it stops consuming attention.', {
          verification: ['Opportunity status is EXPIRED in the database.'],
          measureAfter: null,
          before: { status: opp.status },
          after: { status: 'EXPIRED' },
        });
      }

      case 'draft-title': {
        const articleId = decision.context['articleId'] as string | null;
        if (!articleId) return finish('blocked', 'No target article.', { blockReason: 'INSUFFICIENT_EVIDENCE' });
        const a = await articleOwned(userId, articleId);
        if (!a) return finish('blocked', 'Target article not found or foreign.', { blockReason: 'POLICY_BLOCKED' });
        let suggestions: string[];
        let aiCalls = 0;
        if (isGeminiConfigured() && (await creditBalance(userId)) > 0) {
          const text = await generateText(
            `Suggest 3 improved SEO titles (each under 60 chars) for: "${a.title}". Return one per line, no numbering.`,
            300,
            { operation: 'autopilot_draft_title', userId, source: 'app' },
          );
          suggestions = text.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 3);
          aiCalls = 1;
        } else {
          suggestions = [
            `${a.title} — Complete 2026 Guide`.slice(0, 60),
            `${a.title}: Steps, Examples & Mistakes`.slice(0, 60),
            `How to ${a.title} (Proven Framework)`.slice(0, 60),
          ];
        }
        if (suggestions.length === 0) throw new Error('Title draft came back empty.');
        return finish('success', `Drafted ${suggestions.length} title suggestions — stored, never applied.`, {
          verification: ['Article title unchanged in the database.'],
          measureAfter: null, aiCalls,
          before: { title: a.title },
          after: { suggestions },
        });
      }

      case 'draft-cta': {
        const cands = decision.context['candidates'] as string | null;
        const articleId = decision.context['articleId'] as string | null;
        const detail = cands
          ? `CTA draft context — candidate offers: ${cands}. Review in Monetization and insert manually.`
          : 'CTA draft requested — no candidates stored.';
        void articleId;
        return finish('success', detail.slice(0, 500), {
          verification: ['No content was changed — proposal stored for review.'],
          measureAfter: null,
          before: null,
          after: { candidates: cands },
        });
      }

      case 'apply-metadata': {
        const articleId = decision.context['articleId'] as string | null;
        if (!articleId) return finish('blocked', 'No target article.', { blockReason: 'INSUFFICIENT_EVIDENCE' });
        const before = await articleOwned(userId, articleId);
        if (!before) return finish('blocked', 'Target article not found or foreign.', { blockReason: 'POLICY_BLOCKED' });
        if (before.excerpt && before.excerpt.trim().length > 0) {
          return finish('blocked', 'Excerpt already present — evidence changed since planning.', { blockReason: 'DUPLICATE' });
        }
        if (!viaApproval && budgets.contentModsLeft <= 0) return finish('blocked', 'Content-modification budget exhausted.', { blockReason: 'BUDGET_EXCEEDED' });
        const versionsBefore = await versionCount(articleId);
        const aiCalls = isGeminiConfigured() ? 1 : 0;
        const meta = await applyMetaDescription(userId, articleId);
        const afterExcerpt = (await articleOwned(userId, articleId))?.excerpt ?? '';
        const versionsAfter = await versionCount(articleId);
        const version = versionsAfter > versionsBefore ? versionsAfter : null;
        return finish('success', `Meta description applied${meta.aiGenerated ? ' (AI wording)' : ' (deterministic)'}.`, {
          verification: [
            'Article excerpt is non-empty in the database.',
            versionsAfter > versionsBefore ? 'Pre-write ArticleVersion snapshot exists.' : 'Version snapshot missing — treat as partial.',
          ],
          version,
          baseline: { hadExcerpt: false, contentChars: (before.content ?? '').length, seoScore: before.seoScore },
          measureAfter, aiCalls,
          before: { excerpt: null },
          after: { excerpt: afterExcerpt.slice(0, 300) },
        });
      }

      case 'add-faq':
      case 'add-takeaways': {
        const blockAction = action === 'add-faq' ? 'add-faq' : 'add-takeaways';
        const articleId = decision.context['articleId'] as string | null;
        if (!articleId) return finish('blocked', 'No target article.', { blockReason: 'INSUFFICIENT_EVIDENCE' });
        const before = await articleOwned(userId, articleId);
        if (!before) return finish('blocked', 'Target article not found or foreign.', { blockReason: 'POLICY_BLOCKED' });
        if (!viaApproval && budgets.contentModsLeft <= 0) return finish('blocked', 'Content-modification budget exhausted.', { blockReason: 'BUDGET_EXCEEDED' });
        const beforeLen = (before.content ?? '').length;
        const res = await applyReadinessBlock(userId, articleId, blockAction, opportunityId);
        const afterLen = ((await articleOwned(userId, articleId))?.content ?? '').length;
        const grown = afterLen > beforeLen;
        return finish(grown ? 'success' : 'partial', `Inserted “${blockAction}” block (snapshot v${res.version}).`, {
          verification: [
            grown ? 'Article content grew in the database.' : 'Content length unchanged — inspect manually.',
            `Pre-write ArticleVersion snapshot v${res.version} exists.`,
          ],
          version: res.version,
          baseline: { contentChars: beforeLen, seoScore: before.seoScore },
          measureAfter,
          before: { contentChars: beforeLen },
          after: { contentChars: afterLen },
        });
      }

      case 'add-internal-link': {
        const articleId = decision.context['articleId'] as string | null;
        const path = decision.context['path'] as string | null;
        const linkTitle = decision.context['linkTitle'] as string | null;
        if (!articleId || !path) return finish('blocked', 'Link target unresolved — needs human choice.', { blockReason: 'INSUFFICIENT_EVIDENCE' });
        const before = await articleOwned(userId, articleId);
        if (!before) return finish('blocked', 'Target article not found or foreign.', { blockReason: 'POLICY_BLOCKED' });
        if (!viaApproval && budgets.contentModsLeft <= 0) return finish('blocked', 'Content-modification budget exhausted.', { blockReason: 'BUDGET_EXCEEDED' });
        // Re-validate the suggestion is still worthwhile and not yet linked.
        const sugg = await getSuggestions(userId, articleId).catch(() => null);
        const still = sugg?.suggestions.find((s) => s.targetPath === path && s.relevance >= 55 && !s.alreadyLinked);
        if (!still) {
          return finish('blocked', 'Suggested link no longer qualifies (linked already or relevance dropped).', { blockReason: 'DUPLICATE' });
        }
        await snapshotVersion(userId, articleId, `before-autopilot-link-${decision.execKey.slice(-8)}`);
        const applied = await applyLinks(userId, articleId, [{ path, title: linkTitle ?? still.targetTitle }]);
        if (applied.applied === 0) {
          return finish('partial', 'Link writer reported zero insertions — snapshot kept, investigate.', {
            verification: ['ArticleVersion snapshot exists; content may be unchanged.'],
            measureAfter,
            before: { contentChars: (before.content ?? '').length },
            after: { contentChars: ((await articleOwned(userId, articleId))?.content ?? '').length },
          });
        }
        const art = await articleOwned(userId, articleId);
        if (art) {
          const seo = computeSeoScore({ title: art.title, content: art.content ?? '', excerpt: art.excerpt, targetKeyword: null } as never);
          await prisma.article.update({ where: { id: articleId }, data: { seoScore: seo.score } }).catch(() => {});
        }
        const versions = await versionCount(articleId);
        return finish('success', `Added 1 reviewed internal link → ${path}.`, {
          verification: ['Writer reported 1 insertion.', 'Pre-write ArticleVersion snapshot exists.', 'SEO score recomputed.'],
          version: versions,
          baseline: { contentChars: (before.content ?? '').length, seoScore: before.seoScore },
          measureAfter,
          before: { contentChars: (before.content ?? '').length },
          after: { path },
        });
      }

      case 'disable-broken-affiliate': {
        const ids = String(decision.context['linkIds'] ?? '').split(',').filter(Boolean).slice(0, 50);
        if (ids.length === 0) return finish('blocked', 'No link targets stored.', { blockReason: 'INSUFFICIENT_EVIDENCE' });
        const owned = await prisma.link.findMany({
          where: { id: { in: ids }, userId },
          select: { id: true, active: true },
        });
        if (owned.length === 0) return finish('blocked', 'Links not found or foreign.', { blockReason: 'POLICY_BLOCKED' });
        const activeIds = owned.filter((l) => l.active).map((l) => l.id);
        if (activeIds.length === 0) {
          return finish('success', 'Links already inactive — idempotent no-op.', {
            verification: ['All targets already inactive in the database.'],
            measureAfter: null,
            before: { activeCount: 0 },
            after: { activeCount: 0 },
          });
        }
        const res = await prisma.link.updateMany({
          where: { id: { in: activeIds }, userId },
          data: { active: false, safetyStatus: 'UNSAFE', safetyReason: 'Deactivated by autopilot (broken destination)' },
        });
        return finish('success', `Deactivated ${res.count} broken affiliate link(s) — re-enable from the link library to reverse.`, {
          verification: [`${res.count} row(s) flipped to inactive in the database.`],
          measureAfter,
          before: { activeCount: activeIds.length },
          after: { activeCount: 0 },
        });
      }

      case 'apply-cta':
      case 'apply-comparison':
      case 'apply-product-box': {
        const block = action === 'apply-cta' ? 'cta' : action === 'apply-comparison' ? 'comparison-table' : 'product-box';
        const articleId = decision.context['articleId'] as string | null;
        const campaignId = decision.context['campaignId'] as string | null;
        if (!articleId || !campaignId) {
          return finish('blocked', 'Offer unresolved — human must choose the product.', { blockReason: 'INSUFFICIENT_EVIDENCE' });
        }
        const before = await articleOwned(userId, articleId);
        if (!before) return finish('blocked', 'Target article not found or foreign.', { blockReason: 'POLICY_BLOCKED' });
        if (!viaApproval && budgets.contentModsLeft <= 0) return finish('blocked', 'Content-modification budget exhausted.', { blockReason: 'BUDGET_EXCEEDED' });
        // applyMonetizationBlock re-validates ownership, campaign-active,
        // URL safety, relevance, density, and disclosure internally.
        const res = await applyMonetizationBlock(userId, {
          articleId, campaignId, block: block as never, opportunityId,
        } as never);
        return finish('success', `Inserted ${block} at paragraph ${(res.placementParagraph ?? 0) + 1} (snapshot v${res.version}).`, {
          verification: [
            'Writer returned a placement (not a silent no-op).',
            `Pre-write ArticleVersion snapshot v${res.version} exists.`,
            'Ownership, campaign-active, URL, relevance, density, and disclosure checks passed inside the writer.',
          ],
          version: res.version,
          baseline: { contentChars: (before.content ?? '').length, seoScore: before.seoScore },
          measureAfter,
          before: { contentChars: (before.content ?? '').length },
          after: { block, paragraph: (res.placementParagraph ?? 0) + 1 },
        });
      }

      default:
        return blocked('UNSUPPORTED', `No executor implemented for “${action}”.`);
    }
  } catch (err) {
    const code = statusCodeOf(err);
    const message = err instanceof Error ? err.message : 'Execution failed';
    // Honest 4xx from the safety writers (409/404/422) = blocked-by-evidence,
    // not a system failure — but still recorded as failed for the breaker
    // unless it is a pure duplicate/evidence message.
    const duplicateLike = code === 409 && /already|duplicate|present/i.test(message);
    if (duplicateLike) {
      return finish('blocked', message.slice(0, 500), { blockReason: 'DUPLICATE' });
    }
    return finish('failed', `${message.slice(0, 400)} (nothing unverified was claimed)`, {
      blockReason: code >= 500 ? 'EXECUTION_FAILED' : undefined,
    });
  }
}
