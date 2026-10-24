/**
 * autopilot-action-explanation@v1 — words a deterministic autopilot decision.
 * Input is precomputed (action, risk, evidence lines); the model narrates
 * only. It can never authorize, invent evidence, or change the verdict.
 */

import { z } from 'zod';
import { registerPrompt } from './registry';

export const autopilotActionExplanationInputSchema = z.object({
  action: z.string().min(1).max(60),
  risk: z.enum(['SAFE', 'LOW', 'MEDIUM', 'HIGH']),
  verdict: z.enum(['auto', 'approval', 'report', 'skip']),
  opportunityTitle: z.string().min(1).max(300),
  evidence: z.array(z.string().max(300)).min(1).max(8),
  rollback: z.string().min(1).max(300),
});

export const autopilotActionExplanationOutputSchema = z.object({
  why: z.string().min(10).max(500),
  evidenceRestated: z.array(z.string().min(5).max(200)).max(4),
});

export type AutopilotActionExplanationInput = z.infer<typeof autopilotActionExplanationInputSchema>;
export type AutopilotActionExplanationOutput = z.infer<typeof autopilotActionExplanationOutputSchema>;

registerPrompt({
  name: 'autopilot-action-explanation',
  version: 'v1',
  purpose: 'Answer "why did you do this?" from stored decision facts only.',
  inputSchema: autopilotActionExplanationInputSchema,
  outputSchema: autopilotActionExplanationOutputSchema,
  systemInstruction:
    'You explain an automation decision that software already made from stored evidence. Restate ONLY the evidence given. Never invent metrics, rankings, revenue, or citations. Never claim an action is safe when the input says otherwise. Never approve, authorize, or execute anything. Return ONLY raw JSON.',
  buildUserPrompt: (input: AutopilotActionExplanationInput) =>
    `Action: "${input.action}" (risk ${input.risk}, decision: ${input.verdict}). Opportunity: "${input.opportunityTitle}". Evidence: ${input.evidence.join(' | ')}. Rollback: ${input.rollback}.\n\nReturn ONLY raw JSON: { "why": "<3 sentences max, plain words>", "evidenceRestated": ["<fact>", "...max 4"] }`,
  maxOutputTokens: 400,
});
