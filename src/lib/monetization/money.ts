/**
 * Deterministic money math for the Monetization Engine (Phase 5).
 *
 * HARD RULES (financial safety):
 *  - Amounts are integer minor units (cents). No float money anywhere.
 *  - Currency is ISO-4217 uppercase; NO conversion is ever performed —
 *    totals are reported per currency, never merged.
 *  - EPC (earnings per click) comes from exactly one of two labeled sources:
 *      1. user-calibrated: campaign.epcOverride (dollars/click, user-provided)
 *      2. generic band:    $0.40–$1.60 blended fallback (estimate)
 *  - AI never touches these functions. Estimates are always labeled.
 */

export const DEFAULT_EPC_LOW = 0.4;
export const DEFAULT_EPC_HIGH = 1.6;

const CURRENCY_RE = /^[A-Z]{3}$/;

/** Normalize + validate an ISO-4217 code. Returns null when invalid. */
export function normalizeCurrency(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const v = raw.trim().toUpperCase();
  return CURRENCY_RE.test(v) ? v : null;
}

/** Parse a decimal amount string/number into integer cents. Null when invalid. */
export function parseAmountCents(raw: unknown): number | null {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0 || raw > 100_000_000) return null;
    return Math.round(raw * 100);
  }
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/[$,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const cents = Math.round(parseFloat(cleaned) * 100);
  if (!Number.isFinite(cents) || cents <= 0 || cents > 10_000_000_000) return null;
  return cents;
}

/** Format integer cents as "1,234.56 USD". Deterministic. */
export function formatCents(cents: number, currency: string): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.round(cents));
  const units = Math.floor(abs / 100);
  const rest = String(abs % 100).padStart(2, '0');
  return `${sign}${units.toLocaleString('en-US')}.${rest} ${currency}`;
}

export type EpcSource =
  | { kind: 'user-calibrated'; epc: number; currency: string }
  | { kind: 'generic-band'; low: number; high: number };

/** Resolve which EPC assumption applies. User override always wins. */
export function resolveEpc(epcOverride: number | null, epcCurrency: string | null): EpcSource {
  if (
    typeof epcOverride === 'number' &&
    Number.isFinite(epcOverride) &&
    epcOverride > 0 &&
    epcOverride <= 1000 &&
    normalizeCurrency(epcCurrency ?? '')
  ) {
    return { kind: 'user-calibrated', epc: epcOverride, currency: (epcCurrency as string).toUpperCase() };
  }
  return { kind: 'generic-band', low: DEFAULT_EPC_LOW, high: DEFAULT_EPC_HIGH };
}

/**
 * Estimated revenue range in cents for a click count.
 * Calibrated EPC → point estimate ±15% band (labeled); generic → wide band.
 */
export function estimateRevenueCents(
  clicks: number,
  epc: EpcSource,
  commercialWeight: number,
): { lowCents: number; highCents: number } | null {
  if (!Number.isInteger(clicks) || clicks <= 0) return null;
  const w = Math.max(0.1, Math.min(1, commercialWeight));
  if (epc.kind === 'user-calibrated') {
    const mid = clicks * epc.epc * w * 100;
    return { lowCents: Math.round(mid * 0.85), highCents: Math.round(mid * 1.15) };
  }
  return {
    lowCents: Math.round(clicks * epc.low * w * 100),
    highCents: Math.round(clicks * epc.high * w * 100),
  };
}

/** Sum verified events per currency. No conversion, ever. */
export function sumByCurrency(events: Array<{ currency: string; amountCents: number }>): Array<{
  currency: string;
  totalCents: number;
  transactions: number;
}> {
  const map = new Map<string, { totalCents: number; transactions: number }>();
  for (const e of events) {
    const cur = map.get(e.currency) ?? { totalCents: 0, transactions: 0 };
    cur.totalCents += e.amountCents;
    cur.transactions += 1;
    map.set(e.currency, cur);
  }
  return [...map.entries()]
    .map(([currency, v]) => ({ currency, ...v }))
    .sort((a, b) => b.totalCents - a.totalCents);
}
