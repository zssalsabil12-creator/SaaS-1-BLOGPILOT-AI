/**
 * Deterministic affiliate product matching (Phase 5).
 *
 * Pipeline per (article × candidate offer):
 *   relevance (weighted token overlap: title ×3, keyword ×2, body ×1,
 *             + full product-name phrase bonus)
 *   × commercial-intent boost
 *   × country compatibility gate (known mismatch REJECTS the candidate)
 *   + click-history evidence (same-campaign clicks observed before)
 * Only candidates clearing MIN_RELEVANCE reach AI explanation or the UI.
 * AI never scores, filters, or ranks — it only words the rationale.
 */

export interface MatchCandidate {
  campaignId: string | null;
  linkId: string | null;
  productName: string;
  campaignName: string | null;
  network: string | null;
  country: string | null;
  targetAudience: string | null;
}

export interface ArticleSignals {
  title: string;
  targetKeyword: string | null;
  intent: string;
  contentHead: string; // first ~4000 chars are enough for matching
}

export type CountryCompat =
  | { status: 'match'; detail: string }
  | { status: 'unknown'; detail: string }
  | { status: 'mismatch'; detail: string };

/** Minimum relevance for a candidate to be recommendable. */
export const MIN_RELEVANCE = 25;

function tokens(s: string): string[] {
  return s.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 3);
}

/** Weighted overlap: title hits count 3×, keyword 2×, body 1×. */
export function textRelevance(article: ArticleSignals, productText: string): number {
  const title = new Set(tokens(article.title));
  const keyword = new Set(tokens(article.targetKeyword ?? ''));
  const body = new Set(tokens(article.contentHead));
  const product = tokens(productText);
  if (product.length === 0) return 0;

  let hits = 0;
  let weightSum = 0;
  for (const t of product) {
    let w = 0;
    if (title.has(t)) w = 3;
    else if (keyword.has(t)) w = 2;
    else if (body.has(t)) w = 1;
    hits += w > 0 ? 1 : 0;
    weightSum += w;
  }
  if (hits === 0) return 0;
  // Phrase bonus: the literal product name appears in the article.
  const phrase = productText.trim().length > 4 &&
    `${article.title} ${article.targetKeyword ?? ''} ${article.contentHead}`.toLowerCase().includes(productText.trim().toLowerCase());
  const base = (weightSum / Math.max(3, product.length * 2)) * 100;
  return Math.min(100, Math.round(base + (phrase ? 15 : 0)));
}

/**
 * Country compatibility. Campaign country is free text (e.g. "US", "US, UK",
 * "global", empty). Comparison is case-insensitive against the locale code.
 * Unknown (blank/global) NEVER penalizes — it is labeled, not assumed.
 */
export function countryCompatibility(campaignCountry: string | null, localeCountry: string): CountryCompat {
  const locale = localeCountry.trim().toUpperCase();
  const raw = (campaignCountry ?? '').trim();
  if (raw === '' || raw.toLowerCase() === 'global' || raw.toLowerCase() === 'worldwide' || raw.toLowerCase() === 'all') {
    return { status: 'unknown', detail: 'Offer availability unknown — confirm eligibility in your network dashboard' };
  }
  const parts = raw.split(/[,/|]/).map((p) => p.trim().toUpperCase()).filter(Boolean);
  if (parts.includes(locale)) {
    return { status: 'match', detail: `Offer lists ${locale} availability.` };
  }
  return { status: 'mismatch', detail: `Offer targets ${parts.join(', ')} — not ${locale}.` };
}

export interface ScoredMatch extends MatchCandidate {
  relevance: number;
  compat: CountryCompat;
  scoreReasons: string[];
}

/**
 * Score one candidate. Returns null when rejected (below threshold or known
 * country mismatch). Commercial articles get a documented +15 intent boost.
 */
export function scoreCandidate(
  article: ArticleSignals,
  candidate: MatchCandidate,
  localeCountry: string,
): ScoredMatch | null {
  const compat = countryCompatibility(candidate.country, localeCountry);
  if (compat.status === 'mismatch') return null;

  const relevance = textRelevance(article, `${candidate.productName} ${candidate.campaignName ?? ''}`);
  const commercial = article.intent === 'commercial' || article.intent === 'transactional';
  const boosted = commercial ? Math.min(100, relevance + 15) : relevance;
  if (boosted < MIN_RELEVANCE) return null;

  const reasons = [
    `Topical relevance ${boosted}/100 against title, keyword, and body.`,
    commercial ? 'Article intent is commercial — readers arrive ready to compare.' : 'Contextual fit for a buyer sub-section.',
  ];
  if (compat.status === 'match') reasons.push(compat.detail);
  else reasons.push(compat.detail);

  return { ...candidate, relevance: boosted, compat, scoreReasons: reasons };
}
