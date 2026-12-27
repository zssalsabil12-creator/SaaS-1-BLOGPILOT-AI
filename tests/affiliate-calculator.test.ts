import { describe, expect, it } from 'vitest';
import { calculateAffiliateOffer } from '@/lib/free-tools/affiliate-calculator';

describe('affiliate commission calculations', () => {
  it('calculates a CPS commission from order value and commission rate', () => {
    const r = calculateAffiliateOffer({ model: 'cps', monthlyVisits: 1000, affiliateClickRatePercent: 20, conversionRatePercent: 5, averageOrderValue: 100, commissionRatePercent: 10 });
    expect(r.affiliateClicks).toBe(200);
    expect(r.eligibleActions).toBe(10);
    expect(r.firstMonthCommission).toBe(100);
    expect(r.projectedEpc).toBe(0.5);
    expect(r.projectedRpm).toBe(100);
  });

  it('projects recurring subscription commissions using monthly churn', () => {
    const r = calculateAffiliateOffer({ model: 'recurring', monthlyVisits: 1000, affiliateClickRatePercent: 10, conversionRatePercent: 2, monthlyCustomerValue: 50, commissionRatePercent: 20, projectionMonths: 3, monthlyChurnPercent: 20 });
    expect(r.eligibleActions).toBe(2);
    expect(r.expectedPaidMonths).toBeCloseTo(2.44, 8);
    expect(r.firstMonthCommission).toBe(20);
    expect(r.projectedCommission).toBeCloseTo(48.8, 8);
  });

  it('uses affiliate clicks rather than conversions for CPC', () => {
    const r = calculateAffiliateOffer({ model: 'cpc', monthlyVisits: 1000, affiliateClickRatePercent: 20, conversionRatePercent: 0, payoutPerClick: 0.4 });
    expect(r.eligibleActions).toBe(200);
    expect(r.firstMonthCommission).toBeCloseTo(80, 8);
  });

  it('adds one-time bonus and recurring share for hybrid offers', () => {
    const r = calculateAffiliateOffer({ model: 'hybrid', monthlyVisits: 1000, affiliateClickRatePercent: 10, conversionRatePercent: 2, hybridBonusPerAction: 5, monthlyCustomerValue: 20, commissionRatePercent: 50, projectionMonths: 2, monthlyChurnPercent: 0 });
    expect(r.firstMonthCommission).toBe(30);
    expect(r.projectedCommission).toBe(50);
  });

  it('handles zero traffic without division by zero', () => {
    const r = calculateAffiliateOffer({ model: 'cpl', monthlyVisits: 0, affiliateClickRatePercent: 10, conversionRatePercent: 5, fixedPayout: 15 });
    expect(r.firstMonthEpc).toBe(0);
    expect(r.projectedRpm).toBe(0);
    expect(r.projectedBreakEvenCpc).toBe(0);
  });

  it('bounds percentages and projection duration', () => {
    const r = calculateAffiliateOffer({ model: 'recurring', monthlyVisits: 1000, affiliateClickRatePercent: 150, conversionRatePercent: 120, monthlyCustomerValue: 10, commissionRatePercent: 150, projectionMonths: 120, monthlyChurnPercent: 120 });
    expect(r.affiliateClicks).toBe(1000);
    expect(r.eligibleActions).toBe(1000);
    expect(r.projectionMonths).toBe(60);
    expect(r.expectedPaidMonths).toBe(1);
  });
  it('calculates fixed payouts for CPL, CPA, and CPI action models', () => {
    for (const model of ['cpl', 'cpa', 'cpi'] as const) {
      const r = calculateAffiliateOffer({
        model,
        monthlyVisits: 1000,
        affiliateClickRatePercent: 10,
        conversionRatePercent: 2,
        fixedPayout: 15,
      });
      expect(r.eligibleActions).toBe(2);
      expect(r.firstMonthCommission).toBe(30);
      expect(r.projectedCommission).toBe(30);
    }
  });

  it('calculates recurring revenue-share commissions over the cohort horizon', () => {
    const r = calculateAffiliateOffer({
      model: 'revenue-share',
      monthlyVisits: 2000,
      affiliateClickRatePercent: 10,
      conversionRatePercent: 2,
      averageMonthlyCustomerRevenue: 150,
      commissionRatePercent: 10,
      projectionMonths: 3,
      monthlyChurnPercent: 0,
    });
    expect(r.eligibleActions).toBe(4);
    expect(r.firstMonthCommission).toBe(60);
    expect(r.projectedCommission).toBe(180);
  });

});
