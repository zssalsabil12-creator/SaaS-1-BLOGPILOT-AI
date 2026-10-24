/**
 * Cached AI wording for AI visibility (Phase 8). Same contract as the
 * monetization assist layer: deterministic pre-filtering first (callers only
 * invoke this when real evidence exists), 24h cache, single-credit
 * accounting via the shared structured helper, deterministic fallbacks.
 * AI explains evidence — it never scores, ranks, or invents it.
 */

import { isGeminiConfigured } from '@/lib/gemini';
import { cacheGet, cacheSet, hashKeyParts } from '@/lib/cache';
import { getPrompt } from '@/lib/ai/prompts';
import { requestStructuredOutput } from '@/lib/ai/structured';
import type { AiVisibilityExplanationOutput } from '@/lib/ai/prompts/ai-visibility-explanation';
import type { CitationOpportunityExplanationOutput } from '@/lib/ai/prompts/citation-opportunity-explanation';
import type { AuthorityOpportunityOutput } from '@/lib/ai/prompts/authority-opportunity';
import type { OriginalResearchPlanOutput } from '@/lib/ai/prompts/original-research-plan';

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

export async function explainReadiness(input: {
  articleId: string;
  title: string;
  score: number;
  weakestFactors: string[];
}): Promise<{ data: AiVisibilityExplanationOutput; aiPowered: boolean }> {
  const fallback: AiVisibilityExplanationOutput = {
    summary: `Readiness ${input.score}/100. Weakest areas: ${input.weakestFactors.join(', ') || 'none flagged'}.`,
    whatToImprove: input.weakestFactors.slice(0, 3),
  };
  return cached(`aivis:explain:${hashKeyParts(input.articleId, input.score)}`, async () => {
    const prompt = getPrompt('ai-visibility-explanation', 'v1');
    return requestStructuredOutput<AiVisibilityExplanationOutput>(prompt, {
      title: input.title,
      score: Math.round(input.score),
      weakestFactors: input.weakestFactors,
    });
  }, fallback);
}

export async function explainCitationGap(input: {
  key: string;
  title: string;
  evidence: string[];
}): Promise<{ data: CitationOpportunityExplanationOutput; aiPowered: boolean }> {
  const fallback: CitationOpportunityExplanationOutput = {
    explanation: input.evidence.slice(0, 3).join(' '),
    nextStep: 'Work through the listed evidence, starting with structure.',
  };
  return cached(`aivis:cite:${hashKeyParts(input.key)}`, async () => {
    const prompt = getPrompt('citation-opportunity-explanation', 'v1');
    return requestStructuredOutput<CitationOpportunityExplanationOutput>(prompt, {
      title: input.title,
      evidence: input.evidence,
    });
  }, fallback);
}

export async function explainAuthority(input: {
  key: string;
  title: string;
  context: string[];
}): Promise<{ data: AuthorityOpportunityOutput; aiPowered: boolean }> {
  const fallback: AuthorityOpportunityOutput = {
    summary: 'Authority actions require human outreach — identify relevant targets by hand',
    checklist: input.context.slice(0, 4),
  };
  return cached(`aivis:authority:${hashKeyParts(input.key)}`, async () => {
    const prompt = getPrompt('authority-opportunity', 'v1');
    return requestStructuredOutput<AuthorityOpportunityOutput>(prompt, {
      title: input.title,
      context: input.context,
    });
  }, fallback);
}

export async function planOriginalResearch(input: {
  articleId: string;
  title: string;
  keyword: string | null;
}): Promise<{ data: OriginalResearchPlanOutput; aiPowered: boolean }> {
  const fallback: OriginalResearchPlanOutput = {
    studyDesign: 'Define one comparison or benchmark your readers ask about, then collect the data yourself.',
    methodology: ['Pick 3–6 items to compare', 'Fix the criteria before measuring', 'Record raw results in a sheet'],
    dataFields: ['item', 'criterion', 'measured value', 'date'],
    surveyQuestions: [],
    warnings: ['Never invent results — publish only measured data.'],
  };
  return cached(`aivis:research:${hashKeyParts(input.articleId, input.keyword ?? '')}`, async () => {
    const prompt = getPrompt('original-research-plan', 'v1');
    return requestStructuredOutput<OriginalResearchPlanOutput>(prompt, {
      title: input.title,
      keyword: input.keyword,
    });
  }, fallback);
}
