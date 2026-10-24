/**
 * Data trust levels + freshness policy for AI visibility (Phase 8).
 *
 * Every AI-visibility claim carries a trust level so the UI can never
 * present readiness as observed ranking:
 *  OBSERVED          verifiable first-party or externally supplied signal
 *                    (e.g. an AI referrer recorded in AffiliateClick.referrer)
 *  DERIVED           calculated from stored evidence (e.g. readiness score)
 *  ESTIMATED         clearly labeled heuristic estimate (e.g. revenue upside)
 *  READINESS_SIGNAL  structural proxy (schema, FAQ, freshness, passages)
 *  UNAVAILABLE       no reliable data exists
 *
 * Freshness applies to collected evidence (competitor insights, snapshots).
 * Readiness itself is computed live from current content, so it is always
 * "fresh" — but the evidence behind a gap may be aging or stale.
 */

export type TrustLevel =
  | 'OBSERVED'
  | 'DERIVED'
  | 'ESTIMATED'
  | 'READINESS_SIGNAL'
  | 'UNAVAILABLE';

export const TRUST_LABEL: Record<TrustLevel, string> = {
  OBSERVED: 'Observed',
  DERIVED: 'Derived',
  ESTIMATED: 'Estimate',
  READINESS_SIGNAL: 'Readiness signal',
  UNAVAILABLE: 'Unavailable',
};

/** Centralized freshness thresholds (days) for collected evidence. */
export const FRESHNESS_THRESHOLDS = {
  /** At or below: Fresh. */
  FRESH_DAYS: 7,
  /** Above: Stale (between the two: Aging). */
  STALE_DAYS: 14,
} as const;

export type Freshness = 'Fresh' | 'Aging' | 'Stale' | 'Unavailable';

export function freshnessOf(capturedAt: Date | null, now: number = Date.now()): Freshness {
  if (!capturedAt || Number.isNaN(capturedAt.getTime())) return 'Unavailable';
  const ageDays = (now - capturedAt.getTime()) / 86_400_000;
  if (ageDays <= FRESHNESS_THRESHOLDS.FRESH_DAYS) return 'Fresh';
  if (ageDays <= FRESHNESS_THRESHOLDS.STALE_DAYS) return 'Aging';
  return 'Stale';
}

/** Mandatory honesty footer for any readiness-only assessment. */
export const READINESS_LIMITATION =
  'No direct AI citation observation is available. Readiness describes how understandable and citable this content looks — not whether any AI system cites it.';
