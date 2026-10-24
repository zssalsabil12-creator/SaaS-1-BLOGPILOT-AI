/**
 * revenue-diagnosis@v1 — words a deterministic revenue diagnosis.
 * Input is precomputed evidence (trend numbers, severity, signals); the
 * model narrates with "associated with" language and never invents figures.
 */

import { z } from 'zod';
import { registerPrompt } from './registry';

export const revenueDiagnosisInputSchema = z.object({
  subject: z.string().min(1).max(300),
  severity: z.enum(['severe', 'moderate', 'monetizing', 'healthy']),
  signals: z.array(z.string().max(300)).max(8),
  verifiedChange: z.string().max(120).nullish(),
});

export const revenueDiagnosisOutputSchema = z.object({
  summary: z.string().min(10).max(500),
  likelyContributors: z.array(z.string().min(5).max(220)).min(1).max(4),
});

export type RevenueDiagnosisInput = z.infer<typeof revenueDiagnosisInputSchema>;
export type RevenueDiagnosisOutput = z.infer<typeof revenueDiagnosisOutputSchema>;

registerPrompt({
  name: 'revenue-diagnosis',
  version: 'v1',
  purpose: 'Narrate a precomputed revenue diagnosis without claiming causality.',
  inputSchema: revenueDiagnosisInputSchema,
  outputSchema: revenueDiagnosisOutputSchema,
  systemInstruction:
    'You narrate a revenue diagnosis that software already computed. Use "associated with" / "likely contributing" language — never claim a cause. Never invent numbers. Return ONLY raw JSON.',
  buildUserPrompt: (input: RevenueDiagnosisInput) =>
    `Subject: "${input.subject}". Severity: ${input.severity}. Signals: ${input.signals.join('; ') || 'none'}. Verified change: ${input.verifiedChange || 'n/a'}.\n\nReturn ONLY raw JSON: { "summary": "<3 sentences max>", "likelyContributors": ["<signal, hedged>", "..."] }`,
  maxOutputTokens: 400,
});
