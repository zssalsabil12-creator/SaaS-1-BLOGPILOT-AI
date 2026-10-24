/**
 * Autopilot action-risk model (Phase 9).
 *
 * Central classification for every action the autopilot may consider.
 * Rules:
 *  - Only actions listed here can ever be decided upon. Anything else is
 *    UNSUPPORTED and never executes.
 *  - Every action maps to either a REAL existing executor ('internal') or is
 *    explicitly proposal-only ('proposal'). Proposal-only actions can be
 *    queued for human approval but NEVER auto-mutate, at any level.
 *  - HIGH-risk actions can never execute automatically (hardcoded, not
 *    configurable). Delete-content is additionally never grantable.
 *  - Publish never auto-executes in Phase 9: approval records the decision
 *    and routes to the existing publish flow (quality gate + human).
 */

import type { AutopilotLevel } from '@/lib/growth/types';

export type AutopilotActionKind =
  // SAFE — read-only or opportunity-row maintenance. Never touches content.
  | 'analyze'
  | 'refresh-stale'
  | 'draft-title'
  | 'draft-cta'
  // LOW — small, reversible, versioned content/link writes.
  | 'apply-metadata'
  | 'add-faq'
  | 'add-takeaways'
  | 'add-internal-link'
  | 'disable-broken-affiliate'
  // MEDIUM — content/offer changes with real user-visible impact.
  | 'apply-cta'
  | 'apply-comparison'
  | 'apply-product-box'
  // MEDIUM proposal-only — no safe executor exists; human performs the work.
  | 'refresh-article'
  | 'republish'
  // HIGH — always human. Publish approval routes to the existing flow;
  // delete approval records the decision, the user deletes manually.
  | 'publish'
  | 'delete-content';

export type ActionRisk = 'SAFE' | 'LOW' | 'MEDIUM' | 'HIGH';

export const ACTION_RISK: Record<AutopilotActionKind, ActionRisk> = {
  analyze: 'SAFE',
  'refresh-stale': 'SAFE',
  'draft-title': 'SAFE',
  'draft-cta': 'SAFE',
  'apply-metadata': 'LOW',
  'add-faq': 'LOW',
  'add-takeaways': 'LOW',
  'add-internal-link': 'LOW',
  'disable-broken-affiliate': 'LOW',
  'apply-cta': 'MEDIUM',
  'apply-comparison': 'MEDIUM',
  'apply-product-box': 'MEDIUM',
  'refresh-article': 'MEDIUM',
  republish: 'MEDIUM',
  publish: 'HIGH',
  'delete-content': 'HIGH',
};

export type ExecutorKind = 'internal' | 'proposal';

/**
 * How the action is carried out when authorized.
 * 'internal'  → autopilot calls an existing versioned, audited writer.
 * 'proposal'  → no safe executor exists; the action only ever becomes an
 *               approval request, and approval does NOT mutate (it records
 *               the decision + deep link; the human uses the existing flow).
 */
export const ACTION_EXECUTOR: Record<AutopilotActionKind, ExecutorKind> = {
  analyze: 'internal',
  'refresh-stale': 'internal',
  'draft-title': 'internal',
  'draft-cta': 'internal',
  'apply-metadata': 'internal',
  'add-faq': 'internal',
  'add-takeaways': 'internal',
  'add-internal-link': 'internal',
  'disable-broken-affiliate': 'internal',
  'apply-cta': 'internal',
  'apply-comparison': 'internal',
  'apply-product-box': 'internal',
  'refresh-article': 'proposal',
  republish: 'proposal',
  publish: 'proposal',
  'delete-content': 'proposal',
};

/** Human-readable rollback story for every action (shown before approval). */
export const ACTION_ROLLBACK: Record<AutopilotActionKind, string> = {
  analyze: 'Nothing changes — read-only assessment.',
  'refresh-stale': 'Opportunity rows only — re-detection restores them.',
  'draft-title': 'Nothing changes — suggestions are stored, never applied.',
  'draft-cta': 'Nothing changes — suggestions are stored, never applied.',
  'apply-metadata': 'Reversible via ArticleVersion snapshot taken before the write.',
  'add-faq': 'Reversible via ArticleVersion snapshot taken before the insert.',
  'add-takeaways': 'Reversible via ArticleVersion snapshot taken before the insert.',
  'add-internal-link': 'Reversible via ArticleVersion snapshot taken before the insert.',
  'disable-broken-affiliate': 'Reversible — re-enable the link from the link library.',
  'apply-cta': 'Reversible via ArticleVersion snapshot taken before the insert.',
  'apply-comparison': 'Reversible via ArticleVersion snapshot taken before the insert.',
  'apply-product-box': 'Reversible via ArticleVersion snapshot taken before the insert.',
  'refresh-article': 'Manual edit in the editor (versioned on save).',
  republish: 'Manual republish through the existing publish flow.',
  publish: 'Manual publish through the existing flow (quality gate enforced).',
  'delete-content': 'Manual delete by the owner only — never automatic.',
};

export type AutoVerdict = 'auto' | 'approval' | 'never';

/**
 * Central permission matrix: may `action` run without human approval at
 * `level`? `granted` = explicit user grant for MEDIUM actions at level 3.
 *
 *  L0 manual   → nothing auto (report only).
 *  L1 assisted → nothing auto (everything queues for approval).
 *  L2 smart    → SAFE + LOW auto; MEDIUM/HIGH need approval.
 *  L3 growth   → SAFE + LOW auto; MEDIUM auto only with explicit grant;
 *                HIGH never auto.
 */
export function matrixVerdict(
  action: AutopilotActionKind,
  level: AutopilotLevel,
  granted: boolean,
): AutoVerdict {
  const risk = ACTION_RISK[action];
  if (risk === 'HIGH') return 'never';
  if (level <= 1) return 'approval';
  if (risk === 'SAFE' || risk === 'LOW') return 'auto';
  // MEDIUM at L2/L3.
  if (level >= 3 && granted && isGrantable(action)) return 'auto';
  return 'approval';
}

/**
 * Only MEDIUM actions backed by a versioned internal executor can be
 * explicitly granted for L3 auto-execution. Publish/delete are never
 * grantable; proposal-only actions have no executor to grant.
 */
export function isGrantable(action: AutopilotActionKind): boolean {
  return (
    ACTION_RISK[action] === 'MEDIUM' &&
    ACTION_EXECUTOR[action] === 'internal' &&
    action !== 'publish' &&
    action !== 'delete-content'
  );
}

/** All kinds, for UI/policy validation. */
export const ALL_ACTIONS = Object.keys(ACTION_RISK) as AutopilotActionKind[];
