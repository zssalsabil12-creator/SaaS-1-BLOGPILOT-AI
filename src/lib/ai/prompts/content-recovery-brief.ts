/**
 * content-recovery-brief@v1 — words a deterministic recovery brief.
 * Evidence and recommended changes are precomputed; the model writes the
 * "why now" framing and orders emphasis. It never invents traffic, ranking,
 * revenue, competitor, or product evidence.
 */

import { z } from 'zod';
import { registerPrompt } from './registry';

export const recoveryBriefInputSchema = z.object({
  articleTitle: z.string().min(1).max(300),
  evidence: z.array(z.string().max(300)).min(1).max(8),
  changes: z.array(z.string().max(300)).min(1).max(8),
  priority: z.enum(['high', 'medium', 'low']),
});

export const recoveryBriefOutputSchema = z.object({
  whyNow: z.string().min(10).max(400),
  emphasis: z.string().min(5).max(220),
});

export type RecoveryBriefInput = z.infer<typeof recoveryBriefInputSchema>;
export type RecoveryBriefOutput = z.infer<typeof recoveryBriefOutputSchema>;

registerPrompt({
  name: 'content-recovery-brief',
  version: 'v1',
  purpose: 'Frame a precomputed recovery brief: why now, and what matters most.',
  inputSchema: recoveryBriefInputSchema,
  outputSchema: recoveryBriefOutputSchema,
  systemInstruction:
    'You frame a content recovery brief that software already built. Restate only the given evidence and changes. Never invent metrics or causes. Return ONLY raw JSON.',
  buildUserPrompt: (input: RecoveryBriefInput) =>
    `Article: "${input.articleTitle}" (priority ${input.priority}).\nEvidence: ${input.evidence.join('; ')}.\nPlanned changes: ${input.changes.join('; ')}.\n\nReturn ONLY raw JSON: { "whyNow": "<2 sentences>", "emphasis": "<the single change to do first and why>" }`,
  maxOutputTokens: 350,
});
