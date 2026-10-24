/**
 * Autopilot run summaries + outcome history (Phase 9 §29–32).
 *
 * Deterministic counts and headlines. Outcome history is read from the
 * existing OpportunityAction EXECUTE rows (action, opportunity type, risk,
 * before/after, result) — no ML, no fake learning, just queryable facts.
 */

import prisma from '@/lib/prisma';
import type { AutopilotSitePolicy } from './policy';
import type { AutopilotDecision } from './decide';
import type { ExecutionOutcome } from './execute';

export interface RunSummary {
  headline: string;
  counts: {
    evaluated: number;
    executed: number;
    succeeded: number;
    partial: number;
    failed: number;
    blocked: number;
    awaitingApproval: number;
    reported: number;
    skipped: number;
    deferred: number;
    expired: number;
  };
  executed: string[];
  awaitingApproval: string[];
  failed: string[];
  blocked: string[];
  next: string[];
}

export function summarizeRun(
  decisions: AutopilotDecision[],
  outcomes: ExecutionOutcome[],
  queued: Array<{ opportunityId: string; action: string }>,
  _policy: AutopilotSitePolicy,
): RunSummary {
  void _policy;
  const byVerdict = (v: string) => decisions.filter((d) => d.verdict === v);
  const ok = outcomes.filter((o) => o.status === 'success').length;
  const partial = outcomes.filter((o) => o.status === 'partial').length;
  const failed = outcomes.filter((o) => o.status === 'failed').length;
  const blocked = outcomes.filter((o) => o.status === 'blocked').length;
  const expired = outcomes.filter((o) => o.decision.action === 'refresh-stale' && o.status === 'success').length;

  const counts: RunSummary['counts'] = {
    evaluated: decisions.length,
    executed: outcomes.filter((o) => o.status !== 'blocked').length,
    succeeded: ok,
    partial,
    failed,
    blocked,
    awaitingApproval: queued.length,
    reported: byVerdict('report').length,
    skipped: byVerdict('skip').length,
    deferred: decisions.filter((d) => d.deferred).length,
    expired,
  };

  const headline =
    `Run complete — ${counts.evaluated} evaluated · ${ok} executed · ` +
    `${queued.length} awaiting approval · ${byVerdict('skip').length} skipped · ` +
    `${blocked} blocked · ${failed} failed`;

  const next = decisions
    .filter((d) => d.verdict === 'approval' || d.verdict === 'report')
    .sort((a, b) => b.effectivePriority - a.effectivePriority)
    .slice(0, 5)
    .map((d) => `${d.opportunityTitle.slice(0, 70)} [${d.action}]`);

  return {
    headline,
    counts,
    executed: outcomes.filter((o) => o.status === 'success').map((o) => `${o.decision.opportunityTitle.slice(0, 70)} [${o.decision.action}]`),
    awaitingApproval: queued.map((q) => `${q.opportunityId.slice(0, 8)}… [${q.action}]`),
    failed: outcomes.filter((o) => o.status === 'failed').map((o) => `${o.decision.opportunityTitle.slice(0, 70)} [${o.decision.action}]`),
    blocked: outcomes.filter((o) => o.status === 'blocked').map((o) => `${o.decision.opportunityTitle.slice(0, 70)}: ${o.detail.slice(0, 80)}`),
    next,
  };
}

export interface OutcomeAggregate {
  action: string;
  risk: string;
  success: number;
  partial: number;
  failed: number;
  total: number;
}

/**
 * Learning-loop foundation: aggregate EXECUTE outcomes by action + risk
 * from stored history. Read-only; used by the dashboard "Top actions".
 */
export async function outcomeHistory(
  userId: string,
  opts: { sinceDays?: number; limit?: number } = {},
): Promise<OutcomeAggregate[]> {
  const since = new Date(Date.now() - (opts.sinceDays ?? 90) * 86_400_000);
  const rows = await prisma.opportunityAction.findMany({
    where: { userId, action: 'EXECUTE', createdAt: { gte: since } },
    select: { result: true, error: true },
    take: opts.limit ?? 2000,
  });
  const by = new Map<string, OutcomeAggregate>();
  for (const r of rows) {
    const res = (r.result ?? {}) as Record<string, unknown>;
    if (typeof res['autopilotAction'] !== 'string') continue; // autopilot-attributed only
    if (res['status'] === 'blocked') continue; // policy blocks are not executions
    const key = `${res['autopilotAction']}:${typeof res['risk'] === 'string' ? res['risk'] : '?'}`;
    const agg = by.get(key) ?? {
      action: res['autopilotAction'] as string,
      risk: typeof res['risk'] === 'string' ? (res['risk'] as string) : '?',
      success: 0, partial: 0, failed: 0, total: 0,
    };
    agg.total++;
    if (r.error) agg.failed++;
    else if (Array.isArray(res['verification']) && (res['verification'] as unknown[]).length > 0) agg.success++;
    else agg.partial++;
    by.set(key, agg);
  }
  return [...by.values()].sort((a, b) => b.total - a.total);
}
