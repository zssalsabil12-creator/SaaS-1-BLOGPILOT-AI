/**
 * counterattack-plan@v1 — words a deterministic counterattack plan.
 * Gaps are precomputed evidence strings; the model writes the headline,
 * summary, and first step. It never invents gaps, ranks, or outcomes.
 */

import { z } from 'zod';
import { registerPrompt } from './registry';

export const counterattackPlanInputSchema = z.object({
  domain: z.string().min(1).max(253),
  gaps: z.array(z.string().min(5).max(500)).min(1).max(8),
});

export const counterattackPlanOutputSchema = z.object({
  headline: z.string().min(5).max(120),
  summary: z.string().min(10).max(500),
  firstStep: z.string().min(5).max(220),
});

export type CounterattackPlanInput = z.infer<typeof counterattackPlanInputSchema>;
export type CounterattackPlanOutput = z.infer<typeof counterattackPlanOutputSchema>;

registerPrompt({
  name: 'counterattack-plan',
  version: 'v1',
  purpose: 'Write the headline and prioritization narrative for a precomputed gap list.',
  inputSchema: counterattackPlanInputSchema,
  outputSchema: counterattackPlanOutputSchema,
  systemInstruction:
    'You write the narrative for a counterattack plan whose gaps were computed by software. Reference only the given gaps. No invented metrics, no guaranteed outcomes. Return ONLY raw JSON.',
  buildUserPrompt: (input: CounterattackPlanInput) =>
    `Competitor: ${input.domain}.\nGaps:\n${input.gaps.map((g, i) => `${i + 1}. ${g}`).join('\n')}\n\nReturn ONLY raw JSON: { "headline": "<under 12 words>", "summary": "<3 sentences max>", "firstStep": "<the single highest-leverage action>" }`,
  maxOutputTokens: 400,
});
