/**
 * affiliate-placement@v1 — words the rationale for a deterministically
 * chosen placement (sectionkind + position precomputed by placements.ts).
 * The model never picks positions and never writes article content.
 */

import { z } from 'zod';
import { registerPrompt } from './registry';

export const placementInputSchema = z.object({
  productName: z.string().min(1).max(200),
  placementKind: z.string().min(1).max(40),
  sectionTitle: z.string().max(200).nullish(),
  articleIntent: z.string().max(40),
});

export const placementOutputSchema = z.object({
  rationale: z.string().min(10).max(400),
  readerMoment: z.string().min(5).max(220),
});

export type PlacementInput = z.infer<typeof placementInputSchema>;
export type PlacementOutput = z.infer<typeof placementOutputSchema>;

registerPrompt({
  name: 'affiliate-placement',
  version: 'v1',
  purpose: 'Explain why a pre-selected article section is the right moment for an offer.',
  inputSchema: placementInputSchema,
  outputSchema: placementOutputSchema,
  systemInstruction:
    'You explain affiliate placement decisions that software already made. Describe the reader mindset at that moment. Never invent article content or product facts. Return ONLY raw JSON.',
  buildUserPrompt: (input: PlacementInput) =>
    `Product: "${input.productName}". Placement: ${input.placementKind}${input.sectionTitle ? ` after section "${input.sectionTitle}"` : ''}. Article intent: ${input.articleIntent}.\n\nReturn ONLY raw JSON: { "rationale": "<2 sentences>", "readerMoment": "<what the reader is thinking here>" }`,
  maxOutputTokens: 300,
});
