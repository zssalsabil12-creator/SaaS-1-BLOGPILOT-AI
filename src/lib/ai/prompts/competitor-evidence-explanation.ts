/**
 * competitor-evidence-explanation@v1 — explains stored evidence lines in
 * plain words for the evidence drawer. Input is verbatim evidence; the
 * model translates, never extends it.
 */

import { z } from 'zod';
import { registerPrompt } from './registry';

export const competitorEvidenceInputSchema = z.object({
  gapType: z.string().min(1).max(40),
  evidence: z.array(z.string().max(300)).min(1).max(10),
});

export const competitorEvidenceOutputSchema = z.object({
  explanation: z.string().min(10).max(500),
  whatToCheck: z.array(z.string().min(5).max(200)).min(1).max(3),
});

export type CompetitorEvidenceInput = z.infer<typeof competitorEvidenceInputSchema>;
export type CompetitorEvidenceOutput = z.infer<typeof competitorEvidenceOutputSchema>;

registerPrompt({
  name: 'competitor-evidence-explanation',
  version: 'v1',
  purpose: 'Translate stored gap evidence into plain words plus what to verify.',
  inputSchema: competitorEvidenceInputSchema,
  outputSchema: competitorEvidenceOutputSchema,
  systemInstruction:
    'You explain pre-collected competitive evidence in plain words. Restate only what is given; suggest what the user should verify by hand. Never invent data. Return ONLY raw JSON.',
  buildUserPrompt: (input: CompetitorEvidenceInput) =>
    `Gap type: ${input.gapType}.\nEvidence:\n${input.evidence.map((e, i) => `${i + 1}. ${e}`).join('\n')}\n\nReturn ONLY raw JSON: { "explanation": "<3 sentences max>", "whatToCheck": ["<verifiable check>", "..."] }`,
  maxOutputTokens: 400,
});
