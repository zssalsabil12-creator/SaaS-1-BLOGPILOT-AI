/**
 * Business-value prioritization (Phase 9 §7–8).
 *
 * The Phase 3 priority engine (`priorityScoreFor`) stays the single scoring
 * engine — its `priorityScore` is never rewritten here. This module computes
 * an in-memory `effectivePriority` used ONLY to order candidates inside one
 * autopilot run: base score plus small, capped, fully-documented bonuses for
 * verified business signals. No LLM participates; the AI can never override
 * these deterministic controls.
 */

export interface BusinessSignals {
  /** Sum of verified revenue cents (90d) tied to the opportunity target. */
  verifiedCents90d: number;
  /** Measured GSC click decline % for the target page (negative = decline). */
  gscClickChangePct: number | null;
  /** Competitor overtake backed by insight evidence ≤ 30 days old. */
  competitorOvertakeRecent: boolean;
  /** Observed (referrer-classified) AI-assistant clicks on the target. */
  observedAiClicks: number;
  /** Commercial/transactional intent on the target article. */
  commercialIntent: boolean;
  /** High-value AI-visibility gap (READY signal + revenue or demand). */
  highValueAiGap: boolean;
}

export const BONUS_CAP = 15;

export interface PriorityBreakdown {
  base: number;
  bonuses: Array<{ reason: string; points: number }>;
  effective: number;
}

/** Pure: base priorityScore + capped bonuses. Deterministic, no I/O. */
export function effectivePriority(baseScore: number, signals: BusinessSignals): PriorityBreakdown {
  const bonuses: Array<{ reason: string; points: number }> = [];
  const add = (reason: string, points: number) => {
    const used = bonuses.reduce((s, b) => s + b.points, 0);
    const room = Math.max(0, BONUS_CAP - used);
    if (room > 0) bonuses.push({ reason, points: Math.min(points, room) });
  };

  // High revenue + significant decline → highest business value.
  if (signals.verifiedCents90d > 0 && (signals.gscClickChangePct ?? 0) <= -20) {
    add('Verified revenue with measured traffic decline ≥20%', 8);
  } else if (signals.verifiedCents90d > 0) {
    add('Verified revenue attached', 4);
  }
  // High traffic + no monetization is captured by the detector's own impact;
  // here we only reward commercial intent with real demand behind it.
  if (signals.commercialIntent && (signals.gscClickChangePct ?? 0) > -20) {
    add('Commercial intent with stable demand', 3);
  }
  if (signals.competitorOvertakeRecent) {
    add('Competitor overtake backed by recent evidence', 5);
  }
  if (signals.highValueAiGap) {
    add('High-value AI-visibility gap (revenue or demand present)', 4);
  }
  if (signals.observedAiClicks > 0) {
    add('Observed AI-referrer clicks on target', 3);
  }

  const base = Math.max(0, Math.min(100, Math.round(baseScore)));
  const effective = Math.min(100, base + bonuses.reduce((s, b) => s + b.points, 0));
  return { base, bonuses, effective };
}
