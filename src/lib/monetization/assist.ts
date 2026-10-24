/**
 * AI assistance for monetization — wording only, cost-controlled (Phase 5).
 *
 * Cost-control contract (enforced here, not in callers):
 *  1. Deterministic pre-filter: no campaigns/content → no AI call, ever.
 *  2. Cached per (article, offer, relevance bucket) for 24h.
 *  3. Single-credit accounting preserved: one generateText per call via the
 *     shared structured helper (provider ladder + AiUsage untouched).
 *  4. On AI failure/unconfigured: deterministic fallback text, aiPowered:false.
 * AI never scores, ranks, filters, prices, or computes money.
 */

import { isGeminiConfigured } from '@/lib/gemini';
import { cacheGet, cacheSet, hashKeyParts } from '@/lib/cache';
import { getPrompt } from '@/lib/ai/prompts';
import { requestStructuredOutput } from '@/lib/ai/structured';
import type { ProductMatchOutput } from '@/lib/ai/prompts/affiliate-product-match';
import type { PlacementOutput } from '@/lib/ai/prompts/affiliate-placement';
import type { CtaOutput } from '@/lib/ai/prompts/cta-recommendation';
import type { MonetizationAnalysisOutput } from '@/lib/ai/prompts/monetization-analysis';
import type { ComparisonOutput } from '@/lib/ai/prompts/comparison-table';

const TTL_SEC = 24 * 3600;

async function cached<T>(key: string, compute: () => Promise<T>, fallback: T): Promise<{ data: T; aiPowered: boolean }> {
  if (!isGeminiConfigured()) return { data: fallback, aiPowered: false };
  const hit = await cacheGet<T>(key);
  if (hit) return { data: hit, aiPowered: true };
  try {
    const data = await compute();
    await cacheSet(key, data, TTL_SEC);
    return { data, aiPowered: true };
  } catch {
    return { data: fallback, aiPowered: false };
  }
}

export async function explainMatch(input: {
  articleId: string;
  campaignId: string | null;
  productName: string;
  campaignName: string | null;
  network: string | null;
  articleTitle: string;
  articleKeyword: string | null;
  articleIntent: string;
  relevance: number;
  marketNote: string;
}): Promise<{ data: ProductMatchOutput; aiPowered: boolean }> {
  const fallback: ProductMatchOutput = {
    summary: `“${input.productName}” matches this article topically (relevance ${input.relevance}/100).`,
    bullets: [input.marketNote],
  };
  const key = `monai:match:${hashKeyParts(input.articleId, input.campaignId ?? 'link', Math.round(input.relevance / 10))}`;
  return cached(key, async () => {
    const prompt = getPrompt('affiliate-product-match', 'v1');
    return requestStructuredOutput<ProductMatchOutput>(prompt, {
      productName: input.productName,
      campaignName: input.campaignName,
      network: input.network,
      articleTitle: input.articleTitle,
      articleKeyword: input.articleKeyword,
      articleIntent: input.articleIntent,
      relevance: Math.round(input.relevance),
      marketNote: input.marketNote,
    });
  }, fallback);
}

export async function explainPlacement(input: {
  articleId: string;
  productName: string;
  placementKind: string;
  sectionTitle: string | null;
  articleIntent: string;
  fallbackRationale: string;
}): Promise<{ data: PlacementOutput; aiPowered: boolean }> {
  const fallback: PlacementOutput = {
    rationale: input.fallbackRationale,
    readerMoment: 'The reader is evaluating options.',
  };
  const key = `monai:place:${hashKeyParts(input.articleId, input.productName, input.placementKind)}`;
  return cached(key, async () => {
    const prompt = getPrompt('affiliate-placement', 'v1');
    return requestStructuredOutput<PlacementOutput>(prompt, {
      productName: input.productName,
      placementKind: input.placementKind,
      sectionTitle: input.sectionTitle,
      articleIntent: input.articleIntent,
    });
  }, fallback);
}

export async function suggestCtaCopy(input: {
  articleId: string;
  productName: string;
  articleIntent: string;
  strength: 'soft' | 'comparison' | 'strong';
  articleTitle: string;
  fallbackAnchor: string;
}): Promise<{ data: CtaOutput; aiPowered: boolean }> {
  const fallback: CtaOutput = {
    primary: input.fallbackAnchor,
    alternatives: [],
    why: 'Deterministic default for this intent level.',
  };
  const key = `monai:cta:${hashKeyParts(input.articleId, input.productName, input.strength)}`;
  return cached(key, async () => {
    const prompt = getPrompt('cta-recommendation', 'v1');
    return requestStructuredOutput<CtaOutput>(prompt, {
      productName: input.productName,
      articleIntent: input.articleIntent,
      strength: input.strength,
      articleTitle: input.articleTitle,
    });
  }, fallback);
}

export async function summarizeHealth(input: {
  articleId: string;
  articleTitle: string;
  score: number;
  strong: string[];
  needsAttention: string[];
}): Promise<{ data: MonetizationAnalysisOutput; aiPowered: boolean }> {
  const fallback: MonetizationAnalysisOutput = {
    summary: `Monetization health ${input.score}/100. ${input.needsAttention[0] ?? 'No urgent gaps.'}`,
    nextStep: input.needsAttention[0] ?? 'Keep monitoring click volume.',
  };
  const key = `monai:health:${hashKeyParts(input.articleId, input.score, input.needsAttention.length)}`;
  return cached(key, async () => {
    const prompt = getPrompt('monetization-analysis', 'v1');
    return requestStructuredOutput<MonetizationAnalysisOutput>(prompt, {
      articleTitle: input.articleTitle,
      score: Math.round(input.score),
      strong: input.strong,
      needsAttention: input.needsAttention,
    });
  }, fallback);
}

export async function frameComparison(input: {
  articleId: string;
  products: string[];
  articleTitle: string;
}): Promise<{ data: ComparisonOutput; aiPowered: boolean }> {
  const fallback: ComparisonOutput = {
    intro: 'Here is how the options compare on the facts that matter',
    outro: 'Pick the row that matches your situation, then check the current offer below.',
  };
  const key = `monai:cmp:${hashKeyParts(input.articleId, ...input.products)}`;
  return cached(key, async () => {
    const prompt = getPrompt('comparison-table', 'v1');
    return requestStructuredOutput<ComparisonOutput>(prompt, {
      products: input.products,
      articleTitle: input.articleTitle,
    });
  }, fallback);
}
