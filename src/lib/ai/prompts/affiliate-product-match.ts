/**
 * affiliate-product-match@v1 — words the WHY for a deterministically scored
 * match. Input is an already-filtered candidate (relevance, placement kinds,
 * locale compatibility precomputed by matching.ts). The model explains; it
 * never scores, ranks, or invents product facts.
 */

import { z } from 'zod';
import { registerPrompt } from './registry';

export const productMatchInputSchema = z.object({
  productName: z.string().min(1).max(200),
  campaignName: z.string().max(200).nullish(),
  network: z.string().max(80).nullish(),
  articleTitle: z.string().min(1).max(300),
  articleKeyword: z.string().max(200).nullish(),
  articleIntent: z.string().max(40),
  relevance: z.number().min(0).max(100),
  marketNote: z.string().max(300),
});

export const productMatchOutputSchema = z.object({
  summary: z.string().min(10).max(600),
  bullets: z.array(z.string().min(5).max(220)).min(1).max(4),
});

export type ProductMatchInput = z.infer<typeof productMatchInputSchema>;
export type ProductMatchOutput = z.infer<typeof productMatchOutputSchema>;

registerPrompt({
  name: 'affiliate-product-match',
  version: 'v1',
  purpose: 'Explain in plain words why a pre-scored affiliate offer fits an article.',
  inputSchema: productMatchInputSchema,
  outputSchema: productMatchOutputSchema,
  systemInstruction:
    'You are an affiliate strategist explaining a product match that software already scored. State only what the inputs support. Never invent prices, ratings, commissions, availability, or product claims. Return ONLY raw JSON.',
  buildUserPrompt: (input: ProductMatchInput) =>
    `Product: "${input.productName}"${input.campaignName ? ` (campaign "${input.campaignName}")` : ''}${input.network ? ` via ${input.network}` : ''}.\nArticle: "${input.articleTitle}" (intent: ${input.articleIntent}${input.articleKeyword ? `, keyword: "${input.articleKeyword}"` : ''}).\nDeterministic relevance: ${input.relevance}/100. Market: ${input.marketNote}.\n\nReturn ONLY raw JSON: { "summary": "<2 sentences>", "bullets": ["<reason>", "..."] }`,
  maxOutputTokens: 400,
});
