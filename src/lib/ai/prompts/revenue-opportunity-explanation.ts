/**
 * revenue-opportunity-explanation@v1 — words a deterministic revenue
 * opportunity (upside range + basis are precomputed). The model explains
 * the basis in plain words; it never computes or adjusts the numbers.
 */

import { z } from 'zod';
import { registerPrompt } from './registry';

export const revenueOpportunityInputSchema = z.object({
  subject: z.string().min(1).max(300),
  upsideRange: z.string().min(1).max(120),
  basis: z.array(z.string().max(220)).min(1).max(5),
});

export const revenueOpportunityOutputSchema = z.object({
  explanation: z.string().min(10).max(450),
});

export type RevenueOpportunityInput = z.infer<typeof revenueOpportunityInputSchema>;
export type RevenueOpportunityOutput = z.infer<typeof revenueOpportunityOutputSchema>;

registerPrompt({
  name: 'revenue-opportunity-explanation',
  version: 'v1',
  purpose: 'Explain a precomputed revenue-upside range and its basis.',
  inputSchema: revenueOpportunityInputSchema,
  outputSchema: revenueOpportunityOutputSchema,
  systemInstruction:
    'You explain a revenue opportunity range that software already computed. Repeat the given range and basis faithfully; never adjust figures or promise outcomes. Return ONLY raw JSON.',
  buildUserPrompt: (input: RevenueOpportunityInput) =>
    `Subject: "${input.subject}". Estimated upside: ${input.upsideRange} (ESTIMATE, not guaranteed).\nBasis: ${input.basis.join('; ')}.\n\nReturn ONLY raw JSON: { "explanation": "<3 sentences max>" }`,
  maxOutputTokens: 300,
});
