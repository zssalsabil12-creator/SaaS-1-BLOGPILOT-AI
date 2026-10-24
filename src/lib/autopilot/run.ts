/**
 * Autopilot run loop (Phase 9 §6, §31–32, §36–40).
 *
 * OBSERVE → DETECT → PRIORITIZE → DECIDE → APPROVE IF REQUIRED → EXECUTE
 * → VERIFY → MEASURE → LEARN (outcome history) → REPORT.
 *
 * Guarantees:
 *  - One run per site at a time (claim-based lock with stale reclaim).
 *  - Dry-run performs ZERO mutations (no audit rows, no AI calls, no claims).
 *  - L0 (manual) evaluates and reports only.
 *  - One action's failure never aborts unrelated work (isolation), but
 *    repeated failures trip the circuit breaker (in execute.ts) and pause
 *    the site.
 *  - Quiet hours + open circuit suppress auto-execution; detection and the
 *    approval queue continue.
 */

import prisma from '@/lib/prisma';
import { logActivity, queueForApproval } from '@/lib/agent-governance';
import {
  resolveSitePolicy, isQuietNow, countAutoActionsToday, consecutiveFailures,
  DEFAULTS, type AutopilotSitePolicy,
} from './policy';
import { buildRunPlan, type AutopilotDecision, type RunPlan } from './decide';
import { executeDecision, type ExecutionOutcome, type RunBudgets } from './execute';
import { acquireRunLock, releaseRunLock } from './lock';
import { ACTION_EXECUTOR } from './risk';
import { summarizeRun, type RunSummary } from './report';

export interface QueuedApproval {
  opportunityId: string;
  action: string;
  activityId?: string;
  preview: string | null;
}

export interface RunReport {
  headline: string;
  counts: RunSummary['counts'];
  runId: string;
  siteId: string;
  siteName: string;
  level: number;
  mode: string;
  trigger: 'manual' | 'cron';
  dryRun: boolean;
  startedAt: string;
  finishedAt: string;
  evaluated: number;
  lockReclaimed: boolean;
  locked: boolean;
  quiet: boolean;
  circuitOpen: boolean;
  executed: Array<{ opportunityId: string; action: string; status: string; detail: string }>;
  queued: QueuedApproval[];
  deferred: Array<{ opportunityId: string; action: string; verdict: string }>;
  next: string[];
  outcomes: ExecutionOutcome[];
  decisions: AutopilotDecision[];
}

function manualNextFor(decision: AutopilotDecision): string {
  switch (decision.action) {
    case 'refresh-article': return 'editor';
    case 'republish':
    case 'publish': return 'history';
    case 'delete-content': return 'editor';
    default: return 'opportunities';
  }
}

/** Deterministic human-readable preview for an approval request (no AI). */
async function buildPreview(
  userId: string,
  decision: AutopilotDecision,
): Promise<{ text: string | null; aiCalls: number }> {
  try {
    const articleId = decision.context['articleId'] as string | null;
    if (decision.action === 'add-faq' || decision.action === 'add-takeaways') {
      const mod = await import('@/lib/ai-visibility/apply');
      const article = articleId
        ? await prisma.article.findFirst({ where: { id: articleId, userId }, select: { title: true, excerpt: true, content: true } })
        : null;
      if (!article?.content) return { text: null, aiCalls: 0 };
      if (decision.action === 'add-faq') {
        const blocks = mod.proposeFaqBlocks(article.content);
        if (blocks.length === 0) return { text: null, aiCalls: 0 };
        const md = `## Frequently asked questions\n\n${blocks.map((b) => `### ${b.question}\n\n${b.answer}`).join('\n\n')}`;
        return { text: md.slice(0, 2000), aiCalls: 0 };
      }
      const bullets = mod.proposeTakeaways(article.title, article.excerpt, article.content);
      if (bullets.length === 0) return { text: null, aiCalls: 0 };
      return { text: `## Key takeaways\n\n${bullets.map((b) => `- ${b}`).join('\n')}`.slice(0, 2000), aiCalls: 0 };
    }
    if (decision.action === 'add-internal-link') {
      const path = decision.context['path'];
      const title = decision.context['linkTitle'];
      return { text: `Insert one internal link → ${title ?? path} (${path}) at the highest-relevance paragraph.`, aiCalls: 0 };
    }
    if (decision.action === 'apply-metadata') {
      return { text: 'Generate a meta description for the article and store it as the excerpt (versioned). Exact wording is produced at execution time', aiCalls: 0 };
    }
    if (decision.action === 'disable-broken-affiliate') {
      return { text: `Deactivate ${decision.context['count'] ?? 1} broken affiliate link(s) (reversible flag, no content edit).`, aiCalls: 0 };
    }
    if (decision.action === 'apply-cta' || decision.action === 'apply-comparison' || decision.action === 'apply-product-box') {
      return { text: `Insert a reviewed ${decision.action.replace('apply-', '')} block for the matched campaign (safety checks re-run at execution).`, aiCalls: 0 };
    }
    if (decision.action === 'draft-title' || decision.action === 'draft-cta') {
      return { text: 'Generate suggestions and store them for review — nothing is written to the article', aiCalls: 0 };
    }
  } catch {
    return { text: null, aiCalls: 0 };
  }
  return { text: null, aiCalls: 0 };
}

export async function runAutopilot(
  userId: string,
  siteId: string,
  opts: { dryRun?: boolean; trigger?: 'manual' | 'cron' } = {},
): Promise<RunReport> {
  const dryRun = opts.dryRun === true;
  const trigger = opts.trigger ?? 'manual';
  const startedAt = new Date().toISOString();
  const runId = `run:${siteId}:${Date.now()}`;

  const policy = await resolveSitePolicy(userId, siteId);
  if (!policy) throw Object.assign(new Error('Site not found'), { statusCode: 404 });

  const empty = (extra: Partial<RunReport> = {}): RunReport => {
    const s = summarizeRun([], [], [], policy);
    return {
      headline: s.headline,
      counts: s.counts,
      runId, siteId, siteName: policy.siteName, level: policy.level, mode: policy.mode,
      trigger, dryRun, startedAt, finishedAt: new Date().toISOString(), evaluated: 0,
      lockReclaimed: false, locked: false, quiet: false, circuitOpen: false,
      executed: [], queued: [], deferred: [], next: [], outcomes: [], decisions: [],
      ...extra,
    };
  };

  // Dry-run: plan only. Zero mutations — no lock, no audit rows, no AI calls.
  if (dryRun) {
    const plan = await buildRunPlan(userId, policy);
    const base = empty({ evaluated: plan.evaluated, decisions: plan.decisions });
    const s = summarizeRun(plan.decisions, [], [], policy);
    return {
      ...base,
      headline: s.headline,
      counts: s.counts,
      next: s.next,
      finishedAt: new Date().toISOString(),
    };
  }

  // Real run: lock first.
  const lock = await acquireRunLock(siteId);
  if (!lock.acquired) {
    return empty({ locked: true });
  }

  const outcomes: ExecutionOutcome[] = [];
  const queued: QueuedApproval[] = [];
  let decisions: AutopilotDecision[] = [];
  let evaluated = 0;
  try {
    await logActivity({
      userId, siteId, agent: 'system', action: 'autopilot-run-started',
      targetLabel: `${policy.siteName} (${policy.mode}, ${trigger})`,
      reason: `Level ${policy.level} · trigger ${trigger}`,
    });

    const plan: RunPlan = await buildRunPlan(userId, policy);
    decisions = plan.decisions;
    evaluated = plan.evaluated;

    const quiet = isQuietNow(policy.quietHours);
    const failures = await consecutiveFailures(userId, siteId);
    const circuitOpen = failures >= DEFAULTS.circuitBreakerFailures;

    // Suppress auto-execution under quiet hours or an open breaker.
    // Detection + approval queue continue; nothing sneaks through.
    for (const d of decisions) {
      if (d.verdict !== 'auto') continue;
      if (quiet) {
        d.verdict = 'skip';
        d.blockReason = 'QUIET_HOURS';
        d.evidence = [...d.evidence, 'Quiet hours active — execution paused, detection continues.'];
      } else if (circuitOpen) {
        d.verdict = 'skip';
        d.blockReason = 'CIRCUIT_OPEN';
        d.evidence = [...d.evidence, `${failures} consecutive failures — automatic execution paused, review required.`];
      }
    }

    const policyRef: AutopilotSitePolicy = policy;
    void policyRef;

    if (policy.level > 0 && !policy.paused) {
      const autoToday = await countAutoActionsToday(userId, siteId);
      const budgets: RunBudgets = {
        actionsLeft: Math.min(policy.maxActionsPerRun, Math.max(0, policy.dailyActionLimit - autoToday)),
        contentModsLeft: policy.maxContentModsPerRun,
        aiCallsLeft: policy.maxAiCallsPerRun,
        externalCallsLeft: policy.maxExternalCallsPerRun,
      };

      for (const d of decisions) {
        if (d.verdict === 'auto') {
          if (budgets.actionsLeft <= 0) {
            d.verdict = 'report';
            d.deferred = true;
            d.evidence = [...d.evidence, 'Over run budget — deferred to the next run.'];
            continue;
          }
          try {
            const outcome = await executeDecision(userId, policy, d, budgets);
            outcomes.push(outcome);
            budgets.actionsLeft--;
            if (outcome.decision.action !== 'analyze' && outcome.decision.action !== 'refresh-stale' &&
                outcome.decision.action !== 'draft-title' && outcome.decision.action !== 'draft-cta') {
              // content/link-affecting outcomes consume the mod budget
              if (outcome.status !== 'blocked') budgets.contentModsLeft--;
            }
            budgets.aiCallsLeft -= outcome.aiCalls;
            budgets.externalCallsLeft -= outcome.externalCalls;
            if (outcome.status === 'blocked' && outcome.blockReason === 'BUDGET_EXCEEDED') {
              d.deferred = true;
            }
          } catch (err) {
            // Isolation: one action must never abort unrelated work.
            outcomes.push({
              decision: d, status: 'failed', blockReason: 'EXECUTION_FAILED',
              detail: err instanceof Error ? err.message.slice(0, 400) : 'Execution crashed',
              verification: [], version: null, baseline: null, measureAfter: null,
              aiCalls: 0, externalCalls: 0, before: null, after: null,
            });
          }
          continue;
        }

        if (d.verdict === 'approval') {
          // Read-only SAFE analysis is report-only at every level (no queue noise).
          if (d.action === 'analyze' && ACTION_EXECUTOR[d.action] === 'internal') {
            d.verdict = 'report';
            d.evidence = [...d.evidence, 'Analysis only — see the finding above; no approval needed.'];
            continue;
          }
          const { text } = await buildPreview(userId, d);
          const activityId = await queueForApproval({
            userId, siteId, executionId: d.execKey,
            agent: 'system', action: `autopilot-proposal:${d.action}`,
            targetLabel: `${d.opportunityTitle.slice(0, 200)} [${d.action}, risk ${d.risk}]`,
            reason: [
              d.expectedObjective.slice(0, 200),
              `Evidence: ${d.evidence.slice(0, 3).join(' / ').slice(0, 250)}`,
              `Rollback: ${d.rollback}`,
              d.forcedApprovalNote ?? '',
            ].filter(Boolean).join(' ').slice(0, 500),
            payload: {
              kind: 'autopilot',
              autopilotAction: d.action,
              opportunityId: d.opportunityId,
              execKey: d.execKey,
              siteId,
              risk: d.risk,
              evidence: d.evidence.slice(0, 6),
              rollback: d.rollback,
              preview: text,
              articleId: d.context['articleId'] ?? null,
              campaignId: d.context['campaignId'] ?? null,
              linkIds: d.context['linkIds'] ?? null,
              path: d.context['path'] ?? null,
              linkTitle: d.context['linkTitle'] ?? null,
              manualNext: manualNextFor(d),
              proposalOnly: ACTION_EXECUTOR[d.action] === 'proposal',
            },
          });
          queued.push({ opportunityId: d.opportunityId, action: d.action, activityId, preview: text });
        }
      }
    } else if (policy.paused) {
      for (const d of decisions) {
        if (d.verdict === 'auto') {
          d.verdict = 'skip';
          d.blockReason = 'POLICY_BLOCKED';
          d.evidence = [...d.evidence, `Autopilot paused (${policy.pauseReason ?? 'no reason given'}) — resume to execute.`];
        }
      }
    }
    // L0: decisions stay 'report'/'skip' — nothing executes, nothing queues.

    const deferred = decisions
      .filter((d) => d.deferred)
      .map((d) => ({ opportunityId: d.opportunityId, action: d.action, verdict: d.verdict }));

    const summary = summarizeRun(decisions, outcomes, queued, policy);

    await logActivity({
      userId, siteId, agent: 'system', action: 'autopilot-run-finished',
      targetLabel: `${policy.siteName}: ${summary.headline}`,
      reason: summary.headline.slice(0, 500),
      afterState: { ...summary.counts, executed: summary.executed, awaitingApproval: summary.awaitingApproval } as never,
    });

    return {
      ...summary,
      runId, siteId, siteName: policy.siteName, level: policy.level, mode: policy.mode,
      trigger, dryRun, startedAt, finishedAt: new Date().toISOString(), evaluated,
      lockReclaimed: lock.reclaimedStale, locked: false,
      quiet: isQuietNow(policy.quietHours),
      circuitOpen: (await consecutiveFailures(userId, siteId)) >= DEFAULTS.circuitBreakerFailures,
      executed: outcomes.map((o) => ({
        opportunityId: o.decision.opportunityId, action: o.decision.action,
        status: o.status, detail: o.detail,
      })),
      queued, deferred, outcomes, decisions,
    };
  } finally {
    await releaseRunLock(siteId);
  }
}
