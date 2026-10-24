/**
 * ai-visibility-explanation@v1 — words a deterministic readiness result.
 * Input is precomputed (score + weakest factors); the model narrates only.
 */

import { z } from 'zod';
import { registerPrompt } from './registry';

export const aiVisibilityExplanationInputSchema = z.object({
  title: z.string().min(1).max(300),
  score: z.number().min(0).max(100),
  weakestFactors: z.array(z.string().max(120)).max(8),
});

export const aiVisibilityExplanationOutputSchema = z.object({
  summary: z.string().min(10).max(500),
  whatToImprove: z.array(z.string().min(5).max(200)).max(3),
});

export type AiVisibilityExplanationInput = z.infer<typeof aiVisibilityExplanationInputSchema>;
export type AiVisibilityExplanationOutput = z.infer<typeof aiVisibilityExplanationOutputSchema>;

registerPrompt({
  name: 'ai-visibility-explanation',
  version: 'v1',
  purpose: 'Narrate a precomputed readiness score and its weakest factors.',
  inputSchema: aiVisibilityExplanationInputSchema,
  outputSchema: aiVisibilityExplanationOutputSchema,
  systemInstruction:
    'You narrate an AI-visibility readiness score that software already computed from article structure. Never claim any AI system cites, ranks, or mentions the page. Never invent metrics. Return ONLY raw JSON.',
  buildUserPrompt: (input: AiVisibilityExplanationInput) =>
    `Article: "${input.title}". Readiness: ${input.score}/100 (structural readiness only, not observed AI ranking). Weakest factors: ${input.weakestFactors.join('; ') || 'none'}.\n\nReturn ONLY raw JSON: { "summary": "<3 sentences max>", "whatToImprove": ["<action>", "...max 3"] }`,
  maxOutputTokens: 400,
});
