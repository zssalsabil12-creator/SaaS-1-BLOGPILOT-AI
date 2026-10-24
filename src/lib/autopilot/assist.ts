/**
 * Autopilot AI assistance (Phase 9 §47–48).
 *
 * AI words explanations and summaries from deterministic inputs. It never
 * decides, never authorizes, never invents evidence. Every call is cached
 * 24h, rate-limited by callers, and degrades to a deterministic fallback
 * when the provider is unconfigured or the run AI budget is spent.
 */

import { cacheGet, cacheSet, hashKeyParts } from '@/lib/cache';
import { isGeminiConfigured } from '@/lib/gemini';
import { getPrompt } from '@/lib/ai/prompts';
import { requestStructuredOutput } from '@/lib/ai/structured';
import type { AutopilotActionExplanationOutput } from '@/lib/ai/prompts/autopilot-action-explanation';
import type { AutopilotActionPlanOutput } from '@/lib/ai/prompts/autopilot-action-plan';
import type { AutopilotRunSummaryOutput } from '@/lib/ai/prompts/autopilot-run-summary';
import type { AutopilotDecision } from './decide';

export interface AssistResult<T> {
  data: T;
  aiPowered: boolean;
}

export async function explainDecision(
  decision: AutopilotDecision,
  execKey: string,
): Promise<AssistResult<AutopilotActionExplanationOutput>> {
  const fallback: AutopilotActionExplanationOutput = {
    why: `${decision.action} was ${decision.verdict === 'auto' ? 'executed automatically' : decision.verdict === 'approval' ? 'queued for approval' : 'not executed'} (risk ${decision.risk}). ${decision.expectedObjective}`.slice(0, 500),
    evidenceRestated: decision.evidence.slice(0, 4).map((e) => e.slice(0, 200)),
  };
  const cacheKey = `autopilot:explain:${hashKeyParts(execKey)}`;
  const cached = await cacheGet<AutopilotActionExplanationOutput>(cacheKey);
  if (cached) return { data: cached, aiPowered: true };
  if (!isGeminiConfigured()) return { data: fallback, aiPowered: false };
  try {
    const prompt = getPrompt('autopilot-action-explanation', 'v1');
    const out = await requestStructuredOutput<AutopilotActionExplanationOutput>(prompt, {
      action: decision.action,
      risk: decision.risk,
      verdict: decision.verdict === 'auto' || decision.verdict === 'approval' ? decision.verdict : 'report',
      opportunityTitle: decision.opportunityTitle.slice(0, 300),
      evidence: decision.evidence.slice(0, 8),
      rollback: decision.rollback,
    });
    await cacheSet(cacheKey, out, 24 * 3600);
    return { data: out, aiPowered: true };
  } catch {
    return { data: fallback, aiPowered: false };
  }
}

export async function phrasePlan(input: {
  key: string;
  action: string;
  risk: 'SAFE' | 'LOW' | 'MEDIUM' | 'HIGH';
  opportunityTitle: string;
  proposedChange: string;
  evidence: string[];
  rollback: string;
}): Promise<AssistResult<AutopilotActionPlanOutput>> {
  const fallback: AutopilotActionPlanOutput = {
    plan: input.proposedChange.slice(0, 600),
    risks: [`Risk level: ${input.risk}.`, input.rollback.slice(0, 200)],
  };
  const cacheKey = `autopilot:plan:${hashKeyParts(input.key)}`;
  const cached = await cacheGet<AutopilotActionPlanOutput>(cacheKey);
  if (cached) return { data: cached, aiPowered: true };
  if (!isGeminiConfigured()) return { data: fallback, aiPowered: false };
  try {
    const prompt = getPrompt('autopilot-action-plan', 'v1');
    const out = await requestStructuredOutput<AutopilotActionPlanOutput>(prompt, {
      action: input.action,
      risk: input.risk,
      opportunityTitle: input.opportunityTitle.slice(0, 300),
      proposedChange: input.proposedChange.slice(0, 1000),
      evidence: input.evidence.slice(0, 6),
      rollback: input.rollback,
    });
    await cacheSet(cacheKey, out, 24 * 3600);
    return { data: out, aiPowered: true };
  } catch {
    return { data: fallback, aiPowered: false };
  }
}

export async function summarizeRunAi(input: {
  key: string;
  evaluated: number;
  executed: number;
  succeeded: number;
  failed: number;
  blocked: number;
  awaitingApproval: number;
  skipped: number;
  topActions: string[];
}): Promise<AssistResult<AutopilotRunSummaryOutput>> {
  const fallback: AutopilotRunSummaryOutput = {
    summary: `Evaluated ${input.evaluated}, executed ${input.executed} (${input.succeeded} succeeded, ${input.failed} failed, ${input.blocked} blocked), ${input.awaitingApproval} awaiting approval, ${input.skipped} skipped.`,
  };
  const cacheKey = `autopilot:runsummary:${hashKeyParts(input.key)}`;
  const cached = await cacheGet<AutopilotRunSummaryOutput>(cacheKey);
  if (cached) return { data: cached, aiPowered: true };
  if (!isGeminiConfigured()) return { data: fallback, aiPowered: false };
  try {
    const prompt = getPrompt('autopilot-run-summary', 'v1');
    const out = await requestStructuredOutput<AutopilotRunSummaryOutput>(prompt, input);
    await cacheSet(cacheKey, out, 24 * 3600);
    return { data: out, aiPowered: true };
  } catch {
    return { data: fallback, aiPowered: false };
  }
}
