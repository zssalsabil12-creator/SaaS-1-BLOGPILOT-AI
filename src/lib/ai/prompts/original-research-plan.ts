/**
 * original-research-plan@v1 — designs research methodology ONLY.
 * It plans what to measure and how; it never produces findings, numbers,
 * or conclusions. Results must always be genuinely collected.
 */

import { z } from 'zod';
import { registerPrompt } from './registry';

export const originalResearchInputSchema = z.object({
  title: z.string().min(1).max(300),
  keyword: z.string().max(200).nullish(),
});

export const originalResearchOutputSchema = z.object({
  studyDesign: z.string().min(10).max(400),
  methodology: z.array(z.string().min(5).max(200)).min(1).max(5),
  dataFields: z.array(z.string().min(2).max(80)).min(1).max(8),
  surveyQuestions: z.array(z.string().min(5).max(200)).max(6),
  warnings: z.array(z.string().min(5).max(200)).min(1).max(3),
});

export type OriginalResearchInput = z.infer<typeof originalResearchInputSchema>;
export type OriginalResearchPlanOutput = z.infer<typeof originalResearchOutputSchema>;

registerPrompt({
  name: 'original-research-plan',
  version: 'v1',
  purpose: 'Design honest research methodology — plan only, never results.',
  inputSchema: originalResearchInputSchema,
  outputSchema: originalResearchOutputSchema,
  systemInstruction:
    'You design small research studies (comparison, benchmark, survey). Output methodology, data fields, and optional survey questions only. NEVER invent findings, statistics, or conclusions. Always warn that results must be genuinely collected. Return ONLY raw JSON.',
  buildUserPrompt: (input: OriginalResearchInput) =>
    `Article: "${input.title}".${input.keyword ? ` Keyword: "${input.keyword}".` : ''}\n\nReturn ONLY raw JSON: { "studyDesign": "<2 sentences>", "methodology": ["<step>", "...max 5"], "dataFields": ["<field>", "..."], "surveyQuestions": ["<optional>"], "warnings": ["<honesty warning>", "..."] }`,
  maxOutputTokens: 500,
});
