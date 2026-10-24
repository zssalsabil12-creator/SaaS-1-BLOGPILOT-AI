/**
 * Monetization Health — deterministic article-level diagnostic (Phase 5).
 *
 * Seven factors, each pass/attention/fail from REAL data. The score is a
 * diagnostic aid, never financial certainty. AI may word the summary
 * (monetization-analysis prompt); it never computes the score.
 */

export interface HealthFactor {
  name: string;
  status: 'pass' | 'attention' | 'fail';
  detail: string;
}

export interface MonetizationHealth {
  score: number; // 0–100
  factors: HealthFactor[];
  strong: string[];
  needsAttention: string[];
  limitedData: boolean;
}

export interface HealthInput {
  intent: string;
  hasOffer: boolean;
  bestRelevance: number; // 0–100, 0 when no offer
  offerCountryKnown: boolean;
  offerCountryMismatch: boolean;
  decisionSectionExists: boolean;
  ctaPresent: boolean;
  ctaMatchesIntent: boolean;
  affiliateLinkCount: number;
  densityFlags: string[];
  unsafeLinks: number;
  clicks30d: number;
  verifiedRevenueCents: number;
  gscImpressions28d: number | null; // null = no GSC history
}

function clamp100(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function diagnoseMonetizationHealth(input: HealthInput): MonetizationHealth {
  const factors: HealthFactor[] = [];
  const push = (name: string, status: HealthFactor['status'], detail: string) => {
    factors.push({ name, status, detail });
  };

  const commercial = input.intent === 'commercial' || input.intent === 'transactional';
  push(
    'Commercial intent',
    commercial ? 'pass' : 'attention',
    commercial ? 'Buyer intent — readers arrive ready to compare.' : 'Informational intent — monetize softly with contextual picks.',
  );

  if (!input.hasOffer) {
    push('Offer availability', 'fail', 'No matched affiliate offer for this article.');
  } else if (input.offerCountryMismatch) {
    push('Offer availability', 'fail', 'Best-matching offer is not available in the target market.');
  } else {
    push(
      'Offer availability',
      'pass',
      input.offerCountryKnown ? 'Matched offer lists target-market availability.' : 'Matched offer (market availability unknown — confirm with network).',
    );
  }

  push(
    'Product relevance',
    !input.hasOffer ? 'fail' : input.bestRelevance >= 60 ? 'pass' : input.bestRelevance >= 35 ? 'attention' : 'fail',
    !input.hasOffer ? 'Nothing to score yet.' : `Best match relevance ${input.bestRelevance}/100.`,
  );

  push(
    'Placement quality',
    input.decisionSectionExists ? 'pass' : 'attention',
    input.decisionSectionExists ? 'A decision section (comparison/verdict/review) exists for the offer.' : 'No clear decision section — offer would float without buyer context.',
  );

  if (!input.ctaPresent) {
    push('CTA quality', commercial ? 'fail' : 'attention', 'No detectable call-to-action at the decision point.');
  } else if (!input.ctaMatchesIntent) {
    push('CTA quality', 'attention', 'A CTA exists but its strength does not match the article intent.');
  } else {
    push('CTA quality', 'pass', 'CTA strength matches article intent.');
  }

  if (input.unsafeLinks > 0) {
    push('Affiliate link health', 'fail', `${input.unsafeLinks} tracked link(s) failed the last health scan.`);
  } else if (input.densityFlags.length > 0) {
    push('Affiliate link health', 'attention', input.densityFlags.join(' '));
  } else {
    push(
      'Affiliate link health',
      input.affiliateLinkCount === 0 ? 'attention' : 'pass',
      input.affiliateLinkCount === 0 ? 'No affiliate links placed yet.' : `${input.affiliateLinkCount} tracked placement(s), no density issues.`,
    );
  }

  if (input.verifiedRevenueCents > 0) {
    push('Revenue evidence', 'pass', 'Verified revenue attributed to this article.');
  } else if (input.clicks30d > 0) {
    push('Revenue evidence', 'attention', `${input.clicks30d} real clicks in 30d, no verified revenue yet.`);
  } else {
    push('Revenue evidence', 'attention', input.gscImpressions28d !== null && input.gscImpressions28d > 0 ? 'Search demand exists; no clicks captured yet.' : 'Limited data — no clicks or search history yet.');
  }

  const weights: Record<HealthFactor['status'], number> = { pass: 100, attention: 45, fail: 0 };
  const score = clamp100(factors.reduce((s, f) => s + weights[f.status], 0) / factors.length);
  const limitedData = input.gscImpressions28d === null && input.clicks30d === 0 && input.verifiedRevenueCents === 0;

  return {
    score,
    factors,
    strong: factors.filter((f) => f.status === 'pass').map((f) => f.name),
    needsAttention: factors.filter((f) => f.status !== 'pass').map((f) => `${f.name}: ${f.detail}`),
    limitedData,
  };
}
