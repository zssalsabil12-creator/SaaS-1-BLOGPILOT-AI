import { describe, expect, it } from 'vitest';
import { classifyAttribution, worstAttribution } from '@/lib/revenue/attribution';
import { compareRevenueWindows } from '@/lib/revenue/series';
import { assessArticleRisk, riskPriority } from '@/lib/revenue/risk';

describe('attribution quality', () => {
  it('classifies the full chain explicitly', () => {
    expect(classifyAttribution({ externalId: 'tx1', articleId: 'a', linkId: 'l', campaignId: 'c' })).toBe('VERIFIED');
    expect(classifyAttribution({ externalId: 'tx1', articleId: 'a', linkId: null, campaignId: 'c' })).toBe('VERIFIED');
    expect(classifyAttribution({ externalId: null, articleId: 'a', linkId: 'l', campaignId: null })).toBe('ATTRIBUTED');
    expect(classifyAttribution({ externalId: null, articleId: null, linkId: null, campaignId: 'c' })).toBe('PARTIAL');
    expect(classifyAttribution({ externalId: 'tx1', articleId: null, linkId: null, campaignId: null })).toBe('PARTIAL');
    expect(classifyAttribution({ externalId: null, articleId: null, linkId: null, campaignId: null })).toBe('UNATTRIBUTED');
  });

  it('never claims article attribution on partial evidence', () => {
    expect(classifyAttribution({ externalId: null, articleId: null, linkId: 'l', campaignId: 'c' })).not.toBe('ATTRIBUTED');
    expect(classifyAttribution({ externalId: null, articleId: null, linkId: 'l', campaignId: 'c' })).not.toBe('VERIFIED');
  });

  it('aggregates to the worst quality, null when empty', () => {
    expect(worstAttribution([])).toBeNull();
    expect(
      worstAttribution([
        { externalId: 't', articleId: 'a', linkId: 'l', campaignId: null },
        { externalId: null, articleId: null, linkId: null, campaignId: null },
      ]),
    ).toBe('UNATTRIBUTED');
  });
});

describe('time series', () => {
  const day = 86_400_000;
  const now = new Date('2026-09-04T12:00:00Z').getTime();
  const d = (agoDays: number) => new Date(now - agoDays * day);

  it('compares windows per currency without converting', () => {
    const events = [
      ...Array.from({ length: 10 }, (_, i) => ({ occurredAt: d(i), currency: 'USD', amountCents: 100 })),
      ...Array.from({ length: 5 }, (_, i) => ({ occurredAt: d(30 + i), currency: 'USD', amountCents: 100 })),
      ...Array.from({ length: 4 }, (_, i) => ({ occurredAt: d(i), currency: 'EUR', amountCents: 200 })),
    ];
    const clicks = Array.from({ length: 50 }, (_, i) => ({ createdAt: d(i % 20) }));
    const cmp = compareRevenueWindows(events, clicks, 28, now);
    expect(cmp.days).toBe(28);
    const usd = cmp.byCurrency.find((c) => c.currency === 'USD');
    expect(usd?.cents).toBe(1000);
    expect(usd?.changePct).toBeCloseTo(100, 5);
    expect(usd?.transactions).toBe(10);
    const eur = cmp.byCurrency.find((c) => c.currency === 'EUR');
    expect(eur?.cents).toBe(800);
    expect(eur?.changePct).toBeNull(); // no prior EUR data → null, not zero
    expect(cmp.epc.find((e) => e.currency === 'USD')?.epc).toBeCloseTo(10 / 50, 5);
  });

  it('excludes future and out-of-range rows instead of zero-filling', () => {
    const cmp = compareRevenueWindows(
      [{ occurredAt: new Date(now + day), currency: 'USD', amountCents: 99999 }],
      [],
      7,
      now,
    );
    expect(cmp.byCurrency).toHaveLength(0);
    expect(cmp.transactions).toBe(0);
    expect(cmp.limitedData).toBe(true);
  });
});

describe('article risk', () => {
  const gsc = (clicks: number, pos: number) => ({ clicks, impressions: 5000, ctr: clicks / 5000, position: pos });

  it('detects severe combined deterioration', () => {
    const r = assessArticleRisk({
      gscCur: gsc(260, 11), gscPrev: gsc(520, 4),
      clicksCur: 20, clicksPrev: 60,
      currency: 'USD', revenueCurCents: 3000, revenuePrevCents: 9000,
    });
    expect(r.severity).toBe('severe');
    expect(r.atRisk).toEqual({ currency: 'USD', cents: 6000 });
    expect(r.signals.length).toBeGreaterThanOrEqual(3);
  });

  it('treats steep verified-money moves as self-corroborating', () => {
    const r = assessArticleRisk({
      gscCur: gsc(480, 4.5), gscPrev: gsc(520, 4),
      clicksCur: 20, clicksPrev: 22,
      currency: 'USD', revenueCurCents: 3000, revenuePrevCents: 9000,
    });
    expect(r.severity).toBe('moderate');
    const small = assessArticleRisk({
      gscCur: gsc(480, 4.5), gscPrev: gsc(520, 4),
      clicksCur: 20, clicksPrev: 22,
      currency: 'USD', revenueCurCents: 300, revenuePrevCents: 900,
    });
    expect(small.severity).toBe('healthy'); // sub-floor noise stays quiet
  });

  it('flags traffic-up/revenue-down as monetizing, never causal', () => {
    const r = assessArticleRisk({
      gscCur: gsc(700, 4), gscPrev: gsc(500, 5),
      clicksCur: 80, clicksPrev: 50,
      currency: 'USD', revenueCurCents: 8000, revenuePrevCents: 10000,
    });
    expect(r.severity).toBe('monetizing');
    expect(r.signals.join(' ').toLowerCase()).not.toContain('caused');
    expect(r.atRisk).toEqual({ currency: 'USD', cents: 2000 });
  });

  it('stays healthy on growth and ignores sub-floor noise', () => {
    const r = assessArticleRisk({
      gscCur: gsc(600, 3), gscPrev: gsc(500, 4),
      clicksCur: 60, clicksPrev: 50,
      currency: 'USD', revenueCurCents: 9000, revenuePrevCents: 8000,
    });
    expect(r.severity).toBe('healthy');
    expect(r.atRisk).toBeNull();
    const noise = assessArticleRisk({
      gscCur: null, gscPrev: null, clicksCur: 1, clicksPrev: 3,
      currency: null, revenueCurCents: 50, revenuePrevCents: 90,
    });
    expect(noise.severity).toBe('healthy');
  });

  it('buckets priority with high-value pages first', () => {
    expect(riskPriority('severe', 6000, 6000)).toBe('A');
    expect(riskPriority('severe', 100, 100)).toBe('B');
    expect(riskPriority('moderate', 0, 0)).toBe('B');
    expect(riskPriority('monetizing', 0, 0)).toBe('C');
    expect(riskPriority('healthy', 0, 0)).toBe('D');
  });
});
