import { describe, expect, it } from 'vitest';
import {
  compareWindows,
  classifyTrend,
  assessDecay,
  aggregateDaily,
  TREND_THRESHOLDS,
} from '@/lib/gsc-trends';

const prev = { clicks: 520, impressions: 8200, ctr: 520 / 8200, position: 4 };
const cur = { clicks: 330, impressions: 8400, ctr: 330 / 8400, position: 11 };

describe('compareWindows', () => {
  it('computes signed changes (position negative = improved)', () => {
    const c = compareWindows(cur, prev);
    expect(c.positionChange).toBeCloseTo(7, 5);
    expect(c.clicksChangePct).toBeCloseTo(-36.5, 1);
    expect(c.impressionsChangePct).toBeCloseTo(2.4, 1);
  });

  it('returns nulls instead of zeros when the previous window is empty', () => {
    const c = compareWindows(cur, { clicks: 0, impressions: 0, ctr: 0, position: 0 });
    expect(c.clicksChangePct).toBeNull();
    expect(c.impressionsChangePct).toBeNull();
    expect(c.positionChange).toBeNull();
  });
});

describe('classifyTrend', () => {
  it('flags the textbook decline: ranking loss + traffic decline', () => {
    const kinds = classifyTrend(cur, prev).map((s) => s.kind);
    expect(kinds).toContain('ranking-loss');
    expect(kinds).toContain('traffic-decline');
  });

  it('flags gains symmetrically', () => {
    const kinds = classifyTrend(prev, cur).map((s) => s.kind);
    expect(kinds).toContain('ranking-gain');
    expect(kinds).toContain('traffic-gain');
  });

  it('ignores noise below the click floor', () => {
    const tiny = { clicks: 8, impressions: 900, ctr: 8 / 900, position: 6 };
    const tinier = { clicks: 4, impressions: 900, ctr: 4 / 900, position: 6 };
    const kinds = classifyTrend(tinier, tiny).map((s) => s.kind);
    expect(kinds).not.toContain('traffic-decline'); // -50% but < 20 prev clicks
  });

  it('detects CTR opportunity and quick wins by the documented bands', () => {
    const lowCtr = { clicks: 6, impressions: 600, ctr: 0.01, position: 5 };
    expect(classifyTrend(lowCtr, lowCtr).map((s) => s.kind)).toContain('ctr-opportunity');
    const edge = { clicks: 40, impressions: 150, ctr: 40 / 150, position: 9 };
    expect(classifyTrend(edge, edge).map((s) => s.kind)).toContain('quick-win');
    const tooFar = { clicks: 40, impressions: 150, ctr: 40 / 150, position: 30 };
    expect(classifyTrend(tooFar, tooFar).map((s) => s.kind)).not.toContain('quick-win');
  });
});

describe('assessDecay', () => {
  it('scores real decline and stays silent on stability', () => {
    const d = assessDecay(cur, prev);
    expect(d.decayScore).toBeGreaterThanOrEqual(40);
    expect(d.signals.length).toBeGreaterThan(0);
    const stable = assessDecay(prev, { ...prev });
    expect(stable.decayScore).toBe(0);
    expect(stable.signals).toHaveLength(0);
  });

  it('never scores decay from age alone (identical windows, old content)', () => {
    const old = { ...prev };
    expect(assessDecay(old, { ...old }).decayScore).toBe(0);
  });

  it('grades confidence by impression evidence', () => {
    expect(assessDecay(cur, prev).confidence).toBe('high');
    const thin = assessDecay(
      { clicks: 30, impressions: 150, ctr: 0.2, position: 12 },
      { clicks: 60, impressions: 150, ctr: 0.4, position: 6 },
    );
    expect(['medium', 'low']).toContain(thin.confidence);
  });
});

describe('aggregateDaily', () => {
  it('sums clicks/impressions and weights position honestly', () => {
    const agg = aggregateDaily([
      { clicks: 10, impressions: 100, ctr: 0.1, position: 5 },
      { clicks: 30, impressions: 300, ctr: 0.1, position: 9 },
    ]);
    expect(agg.clicks).toBe(40);
    expect(agg.impressions).toBe(400);
    expect(agg.position).toBeCloseTo(8, 5);
  });

  it('handles empty input without NaN', () => {
    expect(aggregateDaily([])).toEqual({ clicks: 0, impressions: 0, ctr: 0, position: 0 });
  });
});

describe('thresholds', () => {
  it('stay documented and sane', () => {
    expect(TREND_THRESHOLDS.MIN_PREV_CLICKS).toBe(20);
    expect(TREND_THRESHOLDS.POSITION_SHIFT).toBe(3);
  });
});
