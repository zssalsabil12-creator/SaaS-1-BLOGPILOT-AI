import { describe, expect, it } from 'vitest';
import { calculateAffiliateCampaignRoi } from '@/lib/free-tools/affiliate-roi-calculator';

describe('affiliate campaign ROI calculations', () => {
  it('calculates approved commission, reversals, net profit, ROI, and break-even metrics', () => {
    const result = calculateAffiliateCampaignRoi({
      affiliateClicks: 100, conversions: 10, approvalRatePercent: 80, payoutType: 'percentage',
      averageOrderValue: 100, commissionRatePercent: 10, reversalRatePercent: 5,
      paidTrafficSpend: 60, contentProductionCost: 10, otherOperatingCost: 5,
    });
    expect(result.approvedConversions).toBe(8);
    expect(result.referredSales).toBe(800);
    expect(result.grossCommission).toBe(80);
    expect(result.reversedCommission).toBe(4);
    expect(result.netCommission).toBe(76);
    expect(result.totalCampaignCost).toBe(75);
    expect(result.netProfit).toBe(1);
    expect(result.roiPercent).toBeCloseTo(1.333333, 5);
    expect(result.commissionRoas).toBeCloseTo(76 / 60, 8);
    expect(result.netEpc).toBeCloseTo(0.76, 8);
    expect(result.costPerApprovedConversion).toBeCloseTo(9.375, 8);
    expect(result.breakEvenCpc).toBeCloseTo(0.61, 8);
    expect(result.breakEvenApprovedConversions).toBe(8);
  });
  it('supports fixed payouts per approved conversion', () => {
    const result = calculateAffiliateCampaignRoi({
      affiliateClicks: 50, conversions: 10, approvalRatePercent: 100, payoutType: 'fixed',
      fixedPayoutPerApprovedConversion: 12, paidTrafficSpend: 100,
    });
    expect(result.netCommission).toBe(120);
    expect(result.netProfit).toBe(20);
    expect(result.breakEvenApprovedConversions).toBe(9);
    expect(result.breakEvenCpc).toBe(2.4);
  });
  it('returns null when ratios have no valid denominator', () => {
    const result = calculateAffiliateCampaignRoi({
      affiliateClicks: 0, conversions: 0, approvalRatePercent: 80, payoutType: 'fixed',
      fixedPayoutPerApprovedConversion: 10,
    });
    expect(result.roiPercent).toBeNull();
    expect(result.commissionRoas).toBeNull();
    expect(result.costPerApprovedConversion).toBeNull();
    expect(result.breakEvenCpc).toBeNull();
    expect(result.netEpc).toBe(0);
  });
  it('bounds percentages and safely handles negative or non-finite inputs', () => {
    const result = calculateAffiliateCampaignRoi({
      affiliateClicks: -10, conversions: 20, approvalRatePercent: 150, payoutType: 'percentage',
      averageOrderValue: 100, commissionRatePercent: 150, reversalRatePercent: 150,
      paidTrafficSpend: Number.NaN, contentProductionCost: -5,
    });
    expect(result.affiliateClicks).toBe(0);
    expect(result.approvedConversions).toBe(20);
    expect(result.grossCommission).toBe(2000);
    expect(result.reversedCommission).toBe(2000);
    expect(result.netCommission).toBe(0);
    expect(result.totalCampaignCost).toBe(0);
  });
  it('keeps ROI distinct from paid-traffic commission ROAS', () => {
    const result = calculateAffiliateCampaignRoi({
      affiliateClicks: 100, conversions: 5, approvalRatePercent: 100, payoutType: 'fixed',
      fixedPayoutPerApprovedConversion: 10, paidTrafficSpend: 25, contentProductionCost: 15,
    });
    expect(result.netCommission).toBe(50);
    expect(result.netProfit).toBe(10);
    expect(result.roiPercent).toBeCloseTo(25, 8);
    expect(result.commissionRoas).toBe(2);
  });
});
