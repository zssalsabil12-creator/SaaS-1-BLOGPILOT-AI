/**
 * comparison-table@v1 — writes ONLY the prose around a deterministic
 * comparison table (intro line + closing line). Table cells come from
 * campaign data in code; the model never fills cells, prices, or ratings.
 */

import { z } from 'zod';
import { registerPrompt } from './registry';

export const comparisonInputSchema = z.object({
  products: z.array(z.string().min(1).max(200)).min(2).max(5),
  articleTitle: z.string().min(1).max(300),
});

export const comparisonOutputSchema = z.object({
  intro: z.string().min(5).max(220),
  outro: z.string().min(5).max(220),
});

export type ComparisonInput = z.infer<typeof comparisonInputSchema>;
export type ComparisonOutput = z.infer<typeof comparisonOutputSchema>;

registerPrompt({
  name: 'comparison-table',
  version: 'v1',
  purpose: 'Write intro/outro prose framing a data-driven comparison table.',
  inputSchema: comparisonInputSchema,
  outputSchema: comparisonOutputSchema,
  systemInstruction:
    'You write two neutral framing sentences for a product comparison table. No winners declared, no prices, ratings, or claims — the table carries the facts. Return ONLY raw JSON.',
  buildUserPrompt: (input: ComparisonInput) =>
    `Article: "${input.articleTitle}". Products: ${input.products.map((p) => `"${p}"`).join(', ')}.\n\nReturn ONLY raw JSON: { "intro": "<one framing sentence>", "outro": "<one sentence pointing readers to details below>" }`,
  maxOutputTokens: 250,
});
