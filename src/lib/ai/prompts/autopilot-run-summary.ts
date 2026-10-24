/**
 * autopilot-run-summary@v1 — words deterministic run counts.
 * Input is the finished run's tallies; the model writes the headline
 * paragraph. It cannot change numbers or invent outcomes.
 */

import { z } from 'zod';
import { registerPrompt } from './registry';

export const autopilotRunSummaryInputSchema = z.object({
  evaluated: z.number().int().min(0),
  executed: z.number().int().min(0),
  succeeded: z.number().int().min(0),
  failed: z.number().int().min(0),
  blocked: z.number().int().min(0),
  awaitingApproval: z.number().int().min(0),
  skipped: z.number().int().min(0),
  topActions: z.array(z.string().max(200)).max(5),
});

export const autopilotRunSummaryOutputSchema = z.object({
  summary: z.string().min(10).max(500),
});

export type AutopilotRunSummaryInput = z.infer<typeof autopilotRunSummaryInputSchema>;
export type AutopilotRunSummaryOutput = z.infer<typeof autopilotRunSummaryOutputSchema>;

registerPrompt({
  name: 'autopilot-run-summary',
  version: 'v1',
  purpose: 'Write a plain-words paragraph from finished run tallies.',
  inputSchema: autopilotRunSummaryInputSchema,
  outputSchema: autopilotRunSummaryOutputSchema,
  systemInstruction:
    'You summarize an automation run from the exact tallies given. Repeat the numbers exactly — never round, inflate, or add outcomes. Never claim traffic, ranking, or revenue results. Return ONLY raw JSON.',
  buildUserPrompt: (input: AutopilotRunSummaryInput) =>
    `Run tallies — evaluated: ${input.evaluated}, executed: ${input.executed}, succeeded: ${input.succeeded}, failed: ${input.failed}, blocked: ${input.blocked}, awaiting approval: ${input.awaitingApproval}, skipped: ${input.skipped}. Top actions: ${input.topActions.join(' | ') || 'none'}.\n\nReturn ONLY raw JSON: { "summary": "<4 sentences max>" }`,
  maxOutputTokens: 300,
});
