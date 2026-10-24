/**
 * autopilot-action-plan@v1 — words a deterministic approval proposal.
 * Input is the queued proposal (action, preview, evidence, rollback); the
 * model phrases the human-readable plan. It cannot authorize execution.
 */

import { z } from 'zod';
import { registerPrompt } from './registry';

export const autopilotActionPlanInputSchema = z.object({
  action: z.string().min(1).max(60),
  risk: z.enum(['SAFE', 'LOW', 'MEDIUM', 'HIGH']),
  opportunityTitle: z.string().min(1).max(300),
  proposedChange: z.string().min(1).max(1000),
  evidence: z.array(z.string().max(300)).min(1).max(6),
  rollback: z.string().min(1).max(300),
});

export const autopilotActionPlanOutputSchema = z.object({
  plan: z.string().min(10).max(600),
  risks: z.array(z.string().min(5).max(200)).max(3),
});

export type AutopilotActionPlanInput = z.infer<typeof autopilotActionPlanInputSchema>;
export type AutopilotActionPlanOutput = z.infer<typeof autopilotActionPlanOutputSchema>;

registerPrompt({
  name: 'autopilot-action-plan',
  version: 'v1',
  purpose: 'Phrase an approval proposal (change + risks) from stored facts.',
  inputSchema: autopilotActionPlanInputSchema,
  outputSchema: autopilotActionPlanOutputSchema,
  systemInstruction:
    'You phrase an approval request that software already prepared. Describe ONLY the proposed change and evidence given. Never downplay the stated risk. Never invent benefits, metrics, or guarantees. Never approve anything yourself. Return ONLY raw JSON.',
  buildUserPrompt: (input: AutopilotActionPlanInput) =>
    `Proposed action: "${input.action}" (risk ${input.risk}) on "${input.opportunityTitle}". Proposed change: ${input.proposedChange}. Evidence: ${input.evidence.join(' | ')}. Rollback: ${input.rollback}.\n\nReturn ONLY raw JSON: { "plan": "<what will happen, 4 sentences max>", "risks": ["<risk>", "...max 3"] }`,
  maxOutputTokens: 450,
});
