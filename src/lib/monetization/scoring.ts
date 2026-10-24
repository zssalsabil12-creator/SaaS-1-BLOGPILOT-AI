/**
 * Monetization Opportunity Score — centralized deterministic model (Phase 5).
 *
 * score = relevance×0.30 + commercialIntent×0.20 + traffic×0.15
 *       + offerAvailability×0.10 + historicalClicks×0.10
 *       + conversionEvidence×0.05 + placementQuality×0.10
 *
 * Every input is 0–100 from REAL signals (or an explicit low-data fallback
 * that drags the score down, never up). Weights are documented here; the
 * score is transparent prioritization, not financial certainty.
 */

export interface MonetizationScoreInput {
  /** 0–100 topical match (matching.ts). */
  relevance: number;
  /** 0–100 commercial intent of the article/keyword. */
  commercialIntent: number;
  /** 0–100 traffic potential (GSC impressions where available). */
  trafficPotential: number;
  /** 0–100: matched offer exists and is market-compatible. */
  offerAvailability: number;
  /** 0–100 scaled from real click volume (log scale, capped). */
  historicalClicks: number;
  /** 0–100: verified revenue > clicks-only > none. */
  conversionEvidence: number;
  /** 0–100: decision-section placement exists vs missing. */
  placementQuality: number;
  /** True when inputs were thin — caps confidence, never the score itself. */
  limitedData: boolean;
}

export interface MonetizationScore {
  score: number;
  confidence: 'high' | 'medium' | 'low';
  factors: Array<{ name: string; value: number; max: number }>;
}

const WEIGHTS: Array<{ key: keyof Omit<MonetizationScoreInput, 'limitedData'>; label: string; weight: number }> = [
  { key: 'relevance', label: 'Topical relevance', weight: 30 },
  { key: 'commercialIntent', label: 'Commercial intent', weight: 20 },
  { key: 'trafficPotential', label: 'Traffic potential', weight: 15 },
  { key: 'offerAvailability', label: 'Offer availability', weight: 10 },
  { key: 'historicalClicks', label: 'Historical clicks', weight: 10 },
  { key: 'conversionEvidence', label: 'Conversion evidence', weight: 5 },
  { key: 'placementQuality', label: 'Placement quality', weight: 10 },
];

function clamp100(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

/** Log-scale click volume → 0–100 (100 clicks saturates). */
export function clicksToScore(clicks: number): number {
  if (!Number.isFinite(clicks) || clicks <= 0) return 0;
  return clamp100((Math.log10(clicks + 1) / 2) * 100);
}

export function scoreMonetizationOpportunity(input: MonetizationScoreInput): MonetizationScore {
  const factors = WEIGHTS.map(({ key, label, weight }) => ({
    name: label,
    value: Math.round((clamp100(input[key]) / 100) * weight),
    max: weight,
  }));
  const score = clamp100(factors.reduce((s, f) => s + f.value, 0));
  const confidence = input.limitedData ? 'low' : score >= 65 ? 'high' : score >= 40 ? 'medium' : 'low';
  return { score, confidence, factors };
}
