/**
 * GSC trend analysis — pure and deterministic.
 *
 * Converts stored snapshots (never live GSC calls) into historical signals:
 * position/click/impression/CTR changes, gain/loss classification, quick-win
 * and CTR-opportunity detection, and a decay score for the future Content
 * Recovery Engine. Raw rows are never mutated here.
 *
 * Thresholds are centralized below with rationale. They are heuristics for
 * prioritization, not scientific constants — the UI must not present them
 * as exact science.
 */

import { expectedCtr } from './opportunities';

export interface GscMetric {
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface WindowComparison {
  clicksChangePct: number | null;
  impressionsChangePct: number | null;
  ctrChangePct: number | null;
  /** Negative = improved (moved up), positive = deteriorated. */
  positionChange: number | null;
}

function pctChange(cur: number, prev: number): number | null {
  if (!Number.isFinite(cur) || !Number.isFinite(prev) || prev <= 0) return null;
  return ((cur - prev) / prev) * 100;
}

/** Compare two equal-length windows. Nulls mean "cannot tell", never zero. */
export function compareWindows(cur: GscMetric, prev: GscMetric): WindowComparison {
  const positionChange =
    Number.isFinite(cur.position) && Number.isFinite(prev.position) && prev.position > 0
      ? cur.position - prev.position
      : null;
  return {
    clicksChangePct: pctChange(cur.clicks, prev.clicks),
    impressionsChangePct: pctChange(cur.impressions, prev.impressions),
    ctrChangePct: pctChange(cur.ctr, prev.ctr),
    positionChange,
  };
}

// ── Thresholds ──────────────────────────────────────────────────────────────
// Rationale:
//  - MIN_PREV_CLICKS (20): below this, a ±25% swing is a handful of clicks
//    (noise), not a trend.
//  - DECLINE/GAIN_PCT (25%): large enough to matter for action, small enough
//    to catch decay early; matches the legacy live-GSC declining detector.
//  - POSITION_SHIFT (3): a move of 3+ positions typically crosses snippet /
//    page-boundary visibility in the top 20.
//  - CTR benchmark (half of expected CTR for the position): same convention
//    as the live opportunity-center low-CTR detector, so stored and live
//    signals agree.
//  - QUICK_WIN band (positions 4–20, ≥100 impressions/28d): page-one-adjacent
//    queries where on-page work can realistically move the needle.

export const TREND_THRESHOLDS = {
  MIN_PREV_CLICKS: 20,
  DECLINE_PCT: 25,
  GAIN_PCT: 25,
  POSITION_SHIFT: 3,
  MIN_IMPRESSIONS_CTR: 300,
  MIN_IMPRESSIONS_QUICK_WIN: 100,
  QUICK_WIN_POS_MIN: 4,
  QUICK_WIN_POS_MAX: 20,
} as const;

export type TrendSignalKind =
  | 'ranking-loss'
  | 'ranking-gain'
  | 'traffic-decline'
  | 'traffic-gain'
  | 'ctr-opportunity'
  | 'quick-win';

export interface TrendSignal {
  kind: TrendSignalKind;
  detail: string;
}

/**
 * Classify the change between two windows. Returns every signal the evidence
 * supports (a query can be both a quick-win and a CTR opportunity).
 */
export function classifyTrend(cur: GscMetric, prev: GscMetric, cmp?: WindowComparison): TrendSignal[] {
  const c = cmp ?? compareWindows(cur, prev);
  const signals: TrendSignal[] = [];

  if (c.positionChange !== null && c.positionChange >= TREND_THRESHOLDS.POSITION_SHIFT) {
    signals.push({
      kind: 'ranking-loss',
      detail: `Position fell ${prev.position.toFixed(1)} → ${cur.position.toFixed(1)}`,
    });
  }
  if (c.positionChange !== null && c.positionChange <= -TREND_THRESHOLDS.POSITION_SHIFT) {
    signals.push({
      kind: 'ranking-gain',
      detail: `Position improved ${prev.position.toFixed(1)} → ${cur.position.toFixed(1)}`,
    });
  }
  if (
    c.clicksChangePct !== null &&
    c.clicksChangePct <= -TREND_THRESHOLDS.DECLINE_PCT &&
    prev.clicks >= TREND_THRESHOLDS.MIN_PREV_CLICKS
  ) {
    signals.push({
      kind: 'traffic-decline',
      detail: `Clicks fell ${prev.clicks.toLocaleString()} → ${cur.clicks.toLocaleString()} (${c.clicksChangePct.toFixed(0)}%)`,
    });
  }
  if (
    c.clicksChangePct !== null &&
    c.clicksChangePct >= TREND_THRESHOLDS.GAIN_PCT &&
    prev.clicks >= TREND_THRESHOLDS.MIN_PREV_CLICKS
  ) {
    signals.push({
      kind: 'traffic-gain',
      detail: `Clicks grew ${prev.clicks.toLocaleString()} → ${cur.clicks.toLocaleString()} (+${c.clicksChangePct.toFixed(0)}%)`,
    });
  }
  if (
    cur.impressions >= TREND_THRESHOLDS.MIN_IMPRESSIONS_CTR &&
    cur.ctr < expectedCtr(cur.position) * 0.5
  ) {
    signals.push({
      kind: 'ctr-opportunity',
      detail: `${cur.impressions.toLocaleString()} impressions at ${(cur.ctr * 100).toFixed(1)}% CTR — the snippet underperforms its position`,
    });
  }
  if (
    cur.position >= TREND_THRESHOLDS.QUICK_WIN_POS_MIN &&
    cur.position <= TREND_THRESHOLDS.QUICK_WIN_POS_MAX &&
    cur.impressions >= TREND_THRESHOLDS.MIN_IMPRESSIONS_QUICK_WIN
  ) {
    signals.push({
      kind: 'quick-win',
      detail: `Ranking #${cur.position.toFixed(1)} with ${cur.impressions.toLocaleString()} impressions — page-one-adjacent`,
    });
  }
  return signals;
}

export interface DecayAssessment {
  /** 0–100. Rises only with real measured decline, never with age alone. */
  decayScore: number;
  confidence: 'high' | 'medium' | 'low';
  signals: string[];
}

/**
 * Decay foundation for the future Content Recovery Engine. Age alone NEVER
 * produces decay — every point requires measured decline vs the previous
 * window. Weights: clicks 50, position 30, CTR 20.
 */
export function assessDecay(cur: GscMetric, prev: GscMetric, cmp?: WindowComparison): DecayAssessment {
  const c = cmp ?? compareWindows(cur, prev);
  let score = 0;
  const signals: string[] = [];

  if (c.clicksChangePct !== null && c.clicksChangePct <= -TREND_THRESHOLDS.DECLINE_PCT && prev.clicks >= TREND_THRESHOLDS.MIN_PREV_CLICKS) {
    const depth = Math.min(1, Math.abs(c.clicksChangePct) / 60);
    score += Math.round(depth * 50);
    signals.push(`Clicks declined ${c.clicksChangePct.toFixed(0)}% (${prev.clicks.toLocaleString()} → ${cur.clicks.toLocaleString()})`);
  }
  if (c.positionChange !== null && c.positionChange >= TREND_THRESHOLDS.POSITION_SHIFT) {
    const depth = Math.min(1, c.positionChange / 10);
    score += Math.round(depth * 30);
    signals.push(`Position deteriorated ${prev.position.toFixed(1)} → ${cur.position.toFixed(1)}`);
  }
  if (c.ctrChangePct !== null && c.ctrChangePct <= -TREND_THRESHOLDS.DECLINE_PCT && cur.impressions >= 100) {
    const depth = Math.min(1, Math.abs(c.ctrChangePct) / 60);
    score += Math.round(depth * 20);
    signals.push(`CTR declined ${c.ctrChangePct.toFixed(0)}% on ${cur.impressions.toLocaleString()} impressions`);
  }

  const confidence = cur.impressions >= 1000 ? 'high' : cur.impressions >= 200 ? 'medium' : 'low';
  return { decayScore: Math.max(0, Math.min(100, score)), confidence, signals };
}

/** Aggregate daily snapshot rows into one window metric (impression-weighted position). */
export function aggregateDaily(rows: GscMetric[]): GscMetric {
  let clicks = 0;
  let impressions = 0;
  let weightedPosition = 0;
  for (const r of rows) {
    clicks += r.clicks;
    impressions += r.impressions;
    weightedPosition += r.position * r.impressions;
  }
  return {
    clicks,
    impressions,
    ctr: impressions > 0 ? clicks / impressions : 0,
    position: impressions > 0 ? weightedPosition / impressions : 0,
  };
}
