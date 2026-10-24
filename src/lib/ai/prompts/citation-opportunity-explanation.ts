/**
 * citation-opportunity-explanation@v1 — words deterministic gap evidence.
 * Input is pre-collected evidence lines; the model restates them plainly.
 */

import { z } from 'zod';
import { registerPrompt } from './registry';

export const citationOpportunityExplanationInputSchema = z.object({
  title: z.string().min(1).max(300),
  evidence: z.array(z.string().max(300)).min(1).max(8),
});

export const citationOpportunityExplanationOutputSchema = z.object({
  explanation: z.string().min(10).max(500),
  nextStep: z.string().min(5).max(220),
});

export type CitationOpportunityExplanationInput = z.infer<typeof citationOpportunityExplanationInputSchema>;
export type CitationOpportunityExplanationOutput = z.infer<typeof citationOpportunityExplanationOutputSchema>;

registerPrompt({
  name: 'citation-opportunity-explanation',
  version: 'v1',
  purpose: 'Restate collected citation-gap evidence in plain words plus one next step.',
  inputSchema: citationOpportunityExplanationInputSchema,
  outputSchema: citationOpportunityExplanationOutputSchema,
  systemInstruction:
    'You restate competitive citation evidence that software already collected. Do not add findings, numbers, or promises that AI systems will cite anything. Return ONLY raw JSON.',
  buildUserPrompt: (input: CitationOpportunityExplanationInput) =>
    `Opportunity: "${input.title}".\nEvidence:\n${input.evidence.map((e, i) => `${i + 1}. ${e}`).join('\n')}\n\nReturn ONLY raw JSON: { "explanation": "<3 sentences max>", "nextStep": "<the single highest-leverage edit>" }`,
  maxOutputTokens: 350,
});
