/**
 * Revenue-aware scoring — transparent weighted model.
 *
 * Revenue Opportunity Score =
 *   Ranking Potential (20) + Commercial Intent (20) + Traffic Potential (15)
 *   + Affiliate Availability (15) + Conversion Potential (10)
 *   + Competitive Gap (10) + AI Visibility Opportunity (10) = 100
 *
 * Content Revenue Score reuses the same philosophy per-article.
 * Financial output is ALWAYS a labeled range estimate, never a guarantee.
 */

import type { RevenueScoreInput, RevenueScoreResult, ScoreFactor } from './types';

const WEIGHTS: Record<keyof RevenueScoreInput, number> = {
  rankingPotential: 20,
  commercialIntent: 20,
  trafficPotential: 15,
  affiliateAvailability: 15,
  conversionPotential: 10,
  competitiveGap: 10,
  aiVisibilityOpportunity: 10,
};

const LABELS: Record<keyof RevenueScoreInput, string> = {
  rankingPotential: 'Ranking potential',
  commercialIntent: 'Commercial intent',
  trafficPotential: 'Traffic potential',
  affiliateAvailability: 'Affiliate availability',
  conversionPotential: 'Conversion potential',
  competitiveGap: 'Competitive gap',
  aiVisibilityOpportunity: 'AI visibility opportunity',
};

function clamp100(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

/** Heuristic revenue range from score + commercial weight. Clearly an estimate. */
function revenueRangeFor(score: number, commercialIntent: number): string | null {
  if (score < 25) return null; // too weak to estimate honestly
  const base = Math.round((score / 100) * (40 + commercialIntent * 6));
  const low = Math.max(10, Math.round(base * 0.6));
  const high = Math.round(base * 1.6);
  return `$${low}–$${high}/month (estimate)`;
}

export function scoreRevenueOpportunity(input: RevenueScoreInput): RevenueScoreResult {
  const factors: ScoreFactor[] = (Object.keys(WEIGHTS) as Array<keyof RevenueScoreInput>).map((key) => {
    const weight = WEIGHTS[key];
    const value = Math.round((clamp100(input[key]) / 100) * weight);
    return { name: LABELS[key], value, max: weight };
  });
  const score = clamp100(factors.reduce((s, f) => s + f.value, 0));
  return {
    score,
    factors,
    revenueRange: revenueRangeFor(score, clamp100(input.commercialIntent)),
    isEstimate: true,
  };
}

/** Commercial-intent heuristic from keyword text (transparent, no fake volume). */
export function commercialIntentForKeyword(keyword: string): { score: number; why: string } {
  const k = keyword.toLowerCase();
  const buyer = ['best', 'review', 'vs', 'comparison', 'buy', 'price', 'discount', 'coupon', 'deal', 'top 10', 'alternative'];
  const transactional = ['buy', 'price', 'discount', 'coupon', 'deal', 'order', 'cheap'];
  const hits = buyer.filter((w) => k.includes(w));
  const txHits = transactional.filter((w) => k.includes(w));
  if (txHits.length > 0) return { score: 90, why: `Transactional signals: ${txHits.join(', ')}` };
  if (hits.length >= 2) return { score: 80, why: `Strong commercial signals: ${hits.join(', ')}` };
  if (hits.length === 1) return { score: 60, why: `Commercial signal: ${hits[0]}` };
  return { score: 25, why: 'Informational phrasing — monetization via contextual offers' };
}

/** Intent classification (informational / commercial / transactional). */
export function intentForKeyword(keyword: string): 'informational' | 'commercial' | 'transactional' {
  const k = keyword.toLowerCase();
  if (['buy', 'price', 'discount', 'coupon', 'deal', 'order'].some((w) => k.includes(w))) return 'transactional';
  if (['best', 'review', 'vs', 'comparison', 'top 10', 'alternative'].some((w) => k.includes(w))) return 'commercial';
  return 'informational';
}
