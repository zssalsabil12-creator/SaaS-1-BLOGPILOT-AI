/**
 * Pilot prompt: campaign-ideas@v1.
 *
 * Migrated verbatim from the inline prompt previously embedded in
 * `lib/affiliate-ideas.ts` (same instruction text, same 7-item contract).
 * Output schema replicates the old manual coercion exactly: items require
 * title + keyword; unknown enum values fall back to the same defaults the
 * hand-rolled parser used (type → 'informational', intent → 'commercial',
 * affiliateFit → 'secondary').
 */

import { z } from 'zod';
import { registerPrompt } from './registry';

const clusterIdeaSchema = z.object({
  title: z.string().min(1),
  type: z
    .enum(['review', 'comparison', 'alternatives', 'best-x', 'beginners', 'buying-guide', 'informational'])
    .catch('informational'),
  intent: z.enum(['commercial', 'transactional', 'informational']).catch('commercial'),
  keyword: z.string().min(1),
  angle: z.string().catch(''),
  affiliateFit: z.enum(['primary', 'secondary', 'support']).catch('secondary'),
});

export const campaignIdeasInputSchema = z.object({
  productName: z.string().min(1).max(200),
  targetAudience: z.string().max(500).nullish(),
  country: z.string().max(120).nullish(),
});

export const campaignIdeasOutputSchema = z.object({
  ideas: z.array(clusterIdeaSchema).min(1).max(7),
});

export type CampaignIdeasInput = z.infer<typeof campaignIdeasInputSchema>;
export type CampaignIdeasOutput = z.infer<typeof campaignIdeasOutputSchema>;

registerPrompt({
  name: 'campaign-ideas',
  version: 'v1',
  purpose: 'Design the 7-piece commercial content cluster for an affiliate campaign.',
  inputSchema: campaignIdeasInputSchema,
  outputSchema: campaignIdeasOutputSchema,
  systemInstruction:
    'You are an affiliate content strategist. Design the content cluster that ranks AND converts. Return ONLY raw JSON.',
  buildUserPrompt: (input: CampaignIdeasInput) =>
    `Product: "${input.productName}".\nAudience: ${input.targetAudience || 'general buyers'}. Country: ${input.country || 'global'}.\n\nReturn ONLY raw JSON:\n{\n  "ideas": [\n    { "title": "<specific article title>",\n      "type": "review|comparison|alternatives|best-x|beginners|buying-guide|informational",\n      "intent": "commercial|transactional|informational",\n      "keyword": "<primary keyword>",\n      "angle": "<one-sentence unique angle that beats current results>",\n      "affiliateFit": "primary|secondary|support" }\n  ]\n}\nRules: exactly 7 items covering all types above. Titles must be specific (include model/brand/year where natural). No generic filler.`,
  maxOutputTokens: 1100,
});
