/**
 * Revenue-at-risk + decay severity (Phase 6). Deterministic.
 *
 * Combines three independent window comparisons per article:
 *   GSC (clicks/position) + affiliate clicks + verified revenue.
 * Severity:
 *   severe     traffic AND position AND clicks AND revenue all declining
 *   moderate   revenue declining with at least one supporting traffic signal
 *   monetizing traffic growing (or stable) while revenue declines
 *   healthy    otherwise
 * Language rule: signals are "associated with" / "likely contributing" —
 * causality is never claimed. At-risk money = the measured verified decline
 * in the current window (labeled estimate of exposure, not a loss claim).
 */

import { compareWindows, type WindowComparison } from '@/lib/gsc-trends';

export type RiskSeverity = 'severe' | 'moderate' | 'monetizing' | 'healthy';

export interface ArticleRiskInput {
  gscCur: { clicks: number; impressions: number; ctr: number; position: number } | null;
  gscPrev: { clicks: number; impressions: number; ctr: number; position: number } | null;
  clicksCur: number;
  clicksPrev: number;
  /** Single-currency verified sums. Call once per currency — never mixed. */
  currency: string | null;
  revenueCurCents: number;
  revenuePrevCents: number;
}

export interface ArticleRisk {
  severity: RiskSeverity;
  signals: string[];
  /** Measured verified-revenue decline in the input currency, null when none. */
  atRisk: { currency: string; cents: number } | null;
  gsc: WindowComparison | null;
  clicksChangePct: number | null;
  revenueChangePct: number | null;
}

function pct(cur: number, prev: number): number | null {
  if (!Number.isFinite(cur) || !Number.isFinite(prev) || prev <= 0) return null;
  return ((cur - prev) / prev) * 100;
}

const DECLINE_PCT = 20;
const MIN_CLICKS = 5;
const MIN_REVENUE_CENTS = 100;
/** Steep verified-money moves corroborate themselves (Priority-A territory). */
const SUBSTANTIAL_REVENUE_CENTS = 5000;

export function assessArticleRisk(input: ArticleRiskInput): ArticleRisk {
  const signals: string[] = [];
  const gsc = input.gscCur && input.gscPrev ? compareWindows(input.gscCur, input.gscPrev) : null;
  const clicksChangePct = pct(input.clicksCur, input.clicksPrev);
  const revenueChangePct = pct(input.revenueCurCents, input.revenuePrevCents);

  const gscClicksDown = gsc !== null && gsc.clicksChangePct !== null && gsc.clicksChangePct <= -DECLINE_PCT;
  const positionDown = gsc !== null && gsc.positionChange !== null && gsc.positionChange >= 3;
  const clicksDown =
    clicksChangePct !== null && clicksChangePct <= -DECLINE_PCT && input.clicksPrev >= MIN_CLICKS;
  const revenueDown =
    revenueChangePct !== null &&
    revenueChangePct <= -DECLINE_PCT &&
    input.revenuePrevCents >= MIN_REVENUE_CENTS;
  const trafficUp =
    (gsc !== null && gsc.clicksChangePct !== null && gsc.clicksChangePct >= DECLINE_PCT) ||
    (clicksChangePct !== null && clicksChangePct >= DECLINE_PCT);

  if (gscClicksDown && gsc) {
    signals.push(`Search clicks ${gsc.clicksChangePct?.toFixed(0)}% vs prior window (associated signal)`);
  }
  if (positionDown && gsc) {
    signals.push(`Average position deteriorated by ~${gsc.positionChange?.toFixed(1)} places (likely contributing signal)`);
  }
  if (clicksDown) {
    signals.push(`Affiliate clicks ${clicksChangePct?.toFixed(0)}% vs prior window (associated signal)`);
  }
  if (revenueDown) {
    signals.push(`Verified revenue ${revenueChangePct?.toFixed(0)}% vs prior window`);
  }

  let severity: RiskSeverity = 'healthy';
  if (gscClicksDown && positionDown && clicksDown && revenueDown) {
    severity = 'severe';
  } else if (revenueDown && (gscClicksDown || positionDown || clicksDown)) {
    severity = 'moderate';
  } else if (
    trafficUp &&
    revenueChangePct !== null &&
    revenueChangePct < 0 &&
    input.revenuePrevCents >= MIN_REVENUE_CENTS
  ) {
    // Monetization-specific first: traffic growing while revenue declines,
    // even below the 20% band — efficiency, not volume, is the problem.
    severity = 'monetizing';
    signals.push('Traffic is growing but monetization efficiency is declining — review offer quality and placement');
  } else if (revenueDown && input.revenuePrevCents >= SUBSTANTIAL_REVENUE_CENTS) {
    // Steep verified-money decline on a substantial base corroborates
    // itself even when traffic signals are flat (and not growing).
    severity = 'moderate';
    signals.push(`Verified revenue moved ${revenueChangePct?.toFixed(0)}% on a substantial base — investigate even without traffic corroboration`);
  }

  const atRisk =
    severity === 'healthy' || revenueChangePct === null || revenueChangePct >= 0 || input.currency === null
      ? null
      : { currency: input.currency, cents: Math.max(0, input.revenuePrevCents - input.revenueCurCents) };

  return { severity, signals, atRisk, gsc, clicksChangePct, revenueChangePct };
}

/** Priority bucket for risk-driven queue ordering (A highest). */
export function riskPriority(severity: RiskSeverity, atRiskCents: number, verifiedTotalCents: number): 'A' | 'B' | 'C' | 'D' {
  if (severity === 'severe' && (atRiskCents >= 5000 || verifiedTotalCents >= 20000)) return 'A';
  if (severity === 'severe' || severity === 'moderate') return 'B';
  if (severity === 'monetizing') return 'C';
  return 'D';
}
