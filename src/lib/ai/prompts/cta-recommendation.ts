/**
 * cta-recommendation@v1 — words CTA copy for a deterministically chosen
 * strength (soft/comparison/strong from placements.ts). The model writes
 * short button/link copy only; strength selection stays in code.
 */

import { z } from 'zod';
import { registerPrompt } from './registry';

export const ctaInputSchema = z.object({
  productName: z.string().min(1).max(200),
  articleIntent: z.string().max(40),
  strength: z.enum(['soft', 'comparison', 'strong']),
  articleTitle: z.string().min(1).max(300),
});

export const ctaOutputSchema = z.object({
  primary: z.string().min(3).max(80),
  alternatives: z.array(z.string().min(3).max(80)).min(1).max(2),
  why: z.string().min(10).max(300),
});

export type CtaInput = z.infer<typeof ctaInputSchema>;
export type CtaOutput = z.infer<typeof ctaOutputSchema>;

registerPrompt({
  name: 'cta-recommendation',
  version: 'v1',
  purpose: 'Write short CTA copy matching a pre-selected strength level.',
  inputSchema: ctaInputSchema,
  outputSchema: ctaOutputSchema,
  systemInstruction:
    'You write short affiliate call-to-action copy. No prices, discounts, urgency claims, or guarantees — plain, honest action language. Return ONLY raw JSON.',
  buildUserPrompt: (input: CtaInput) =>
    `Product: "${input.productName}". Article: "${input.articleTitle}" (intent: ${input.articleIntent}). Required strength: ${input.strength}.\n\nReturn ONLY raw JSON: { "primary": "<CTA>", "alternatives": ["<CTA>", "<CTA>"], "why": "<one sentence on strength fit>" }`,
  maxOutputTokens: 300,
});
