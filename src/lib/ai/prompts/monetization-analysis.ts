/**
 * monetization-analysis@v1 — summarizes a deterministic Monetization Health
 * diagnostic in plain words. Input is the computed factor list; the model
 * narrates it. It never scores and never sees money amounts.
 */

import { z } from 'zod';
import { registerPrompt } from './registry';

export const analysisInputSchema = z.object({
  articleTitle: z.string().min(1).max(300),
  score: z.number().min(0).max(100),
  strong: z.array(z.string().max(120)).max(10),
  needsAttention: z.array(z.string().max(220)).max(10),
});

export const analysisOutputSchema = z.object({
  summary: z.string().min(10).max(500),
  nextStep: z.string().min(5).max(220),
});

export type MonetizationAnalysisInput = z.infer<typeof analysisInputSchema>;
export type MonetizationAnalysisOutput = z.infer<typeof analysisOutputSchema>;

registerPrompt({
  name: 'monetization-analysis',
  version: 'v1',
  purpose: 'Narrate a precomputed monetization health diagnostic and name the single next step.',
  inputSchema: analysisInputSchema,
  outputSchema: analysisOutputSchema,
  systemInstruction:
    'You narrate a monetization diagnostic that software already computed. Do not add new findings, numbers, or revenue claims. Return ONLY raw JSON.',
  buildUserPrompt: (input: MonetizationAnalysisInput) =>
    `Article: "${input.articleTitle}". Health score: ${input.score}/100.\nStrong: ${input.strong.join('; ') || 'none'}.\nNeeds attention: ${input.needsAttention.join('; ') || 'none'}.\n\nReturn ONLY raw JSON: { "summary": "<3 sentences max>", "nextStep": "<the single highest-leverage action>" }`,
  maxOutputTokens: 350,
});
