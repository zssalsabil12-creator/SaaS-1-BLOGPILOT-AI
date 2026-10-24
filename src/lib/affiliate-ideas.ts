/**
 * Commercial Content Cluster generator.
 *
 * For an affiliate campaign, proposes the cluster of commercial + supporting
 * articles around the product (reviews, comparisons, alternatives, best-X,
 * buying guide, informational support pieces). One cached AI call.
 */

import { isGeminiConfigured } from './gemini';
import { cacheGet, cacheSet, hashKeyParts } from './cache';
import { getPrompt } from './ai/prompts';
import { requestStructuredOutput, StructuredOutputError } from './ai/structured';
import type { CampaignIdeasOutput } from './ai/prompts/campaign-ideas';

export interface ClusterIdea {
  title: string;
  type: 'review' | 'comparison' | 'alternatives' | 'best-x' | 'beginners' | 'buying-guide' | 'informational';
  intent: 'commercial' | 'transactional' | 'informational';
  keyword: string;
  angle: string;
  affiliateFit: 'primary' | 'secondary' | 'support';
}

export interface CampaignIdeas {
  productName: string;
  ideas: ClusterIdea[];
  aiPowered: boolean;
  note?: string;
}

const FALLBACK_TEMPLATES: Array<Omit<ClusterIdea, 'title' | 'keyword'>> = [
  { type: 'review', intent: 'commercial', angle: 'Hands-on review covering strengths, weaknesses, and who should buy.', affiliateFit: 'primary' },
  { type: 'best-x', intent: 'commercial', angle: 'Roundup where the product competes — position honestly within a stronger list.', affiliateFit: 'primary' },
  { type: 'comparison', intent: 'commercial', angle: 'Head-to-head vs the closest competitor with a clear verdict table.', affiliateFit: 'primary' },
  { type: 'alternatives', intent: 'commercial', angle: 'Alternatives list capturing buyers comparing options before purchase.', affiliateFit: 'secondary' },
  { type: 'beginners', intent: 'informational', angle: 'Beginner guide feeding top-of-funnel traffic into the cluster.', affiliateFit: 'support' },
  { type: 'buying-guide', intent: 'transactional', angle: 'Buying guide answering pre-purchase questions with criteria-based picks.', affiliateFit: 'primary' },
  { type: 'informational', intent: 'informational', angle: 'How-it-works explainer building topical authority around the product space.', affiliateFit: 'support' },
];

export async function generateCampaignIdeas(campaign: {
  productName: string;
  targetAudience?: string | null;
  country?: string | null;
  intent?: string | null;
}): Promise<CampaignIdeas> {
  const digest = hashKeyParts(campaign.productName, campaign.targetAudience || '', campaign.country || '');
  const key = `campideas:v1:${digest}`;
  const cached = await cacheGet<{ ideas: ClusterIdea[]; aiPowered: boolean }>(key);
  if (cached) return { productName: campaign.productName, ...cached };

  if (!isGeminiConfigured()) {
    return {
      productName: campaign.productName,
      aiPowered: false,
      note: 'Heuristic template cluster (AI unavailable).',
      ideas: FALLBACK_TEMPLATES.map(t => ({
        ...t,
        title: buildTitleFromTemplate(t.type, campaign.productName),
        keyword: `${campaign.productName} ${t.type}`.toLowerCase(),
      })),
    };
  }

  const prompt = getPrompt('campaign-ideas', 'v1');

  try {
    const out = await requestStructuredOutput<CampaignIdeasOutput>(prompt, {
      productName: campaign.productName,
      targetAudience: campaign.targetAudience ?? null,
      country: campaign.country ?? null,
    });
    const ideas: ClusterIdea[] = out.ideas.slice(0, 7);

    if (ideas.length === 0) throw new StructuredOutputError(prompt.name, prompt.version, 'empty idea list');
    const result = { ideas, aiPowered: true };
    await cacheSet(key, result, 24 * 3600);
    return { productName: campaign.productName, ...result };
  } catch {
    return {
      productName: campaign.productName,
      aiPowered: false,
      note: 'AI generation failed — showing heuristic template cluster.',
      ideas: FALLBACK_TEMPLATES.map(t => ({
        ...t,
        title: buildTitleFromTemplate(t.type, campaign.productName),
        keyword: `${campaign.productName} ${t.type}`.toLowerCase(),
      })),
    };
  }
}

function buildTitleFromTemplate(type: string, product: string): string {
  switch (type) {
    case 'review': return `${product} Review: Is It Worth It?`;
    case 'best-x': return `Best Alternatives to ${product}`;
    case 'comparison': return `${product} vs Competitors: Honest Comparison`;
    case 'alternatives': return `Top Alternatives to ${product} in ${new Date().getFullYear()}`;
    case 'beginners': return `${product} for Beginners: Getting Started`;
    case 'buying-guide': return `${product} Buying Guide`;
    default: return `How ${product}-Style Products Work`;
  }
}
