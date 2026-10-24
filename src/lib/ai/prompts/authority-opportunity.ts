/**
 * authority-opportunity@v1 — turns observed authority context into a
 * MANUAL checklist. Never automated outreach, buying, exchange, or spam —
 * the output is always human tasks.
 */

import { z } from 'zod';
import { registerPrompt } from './registry';

export const authorityOpportunityInputSchema = z.object({
  title: z.string().min(1).max(300),
  context: z.array(z.string().max(300)).min(1).max(6),
});

export const authorityOpportunityOutputSchema = z.object({
  summary: z.string().min(10).max(400),
  checklist: z.array(z.string().min(5).max(200)).min(1).max(5),
});

export type AuthorityOpportunityInput = z.infer<typeof authorityOpportunityInputSchema>;
export type AuthorityOpportunityOutput = z.infer<typeof authorityOpportunityOutputSchema>;

registerPrompt({
  name: 'authority-opportunity',
  version: 'v1',
  purpose: 'Produce a manual-only authority checklist from observed context.',
  inputSchema: authorityOpportunityInputSchema,
  outputSchema: authorityOpportunityOutputSchema,
  systemInstruction:
    'You produce manual authority-building tasks for a human. Forbid automated outreach, link buying or exchange, mass email, fake reviews, and artificial citations — every item must be doable honestly by hand. Return ONLY raw JSON.',
  buildUserPrompt: (input: AuthorityOpportunityInput) =>
    `Topic: "${input.title}".\nObserved context:\n${input.context.map((c, i) => `${i + 1}. ${c}`).join('\n')}\n\nReturn ONLY raw JSON: { "summary": "<2 sentences>", "checklist": ["<manual task>", "...max 5"] }`,
  maxOutputTokens: 400,
});
