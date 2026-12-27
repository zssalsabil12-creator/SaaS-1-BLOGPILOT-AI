export type AffiliatePayoutType = 'percentage' | 'fixed';
export interface AffiliateCampaignRoiInput {
  affiliateClicks: number; conversions: number; approvalRatePercent: number; payoutType: AffiliatePayoutType;
  averageOrderValue?: number; commissionRatePercent?: number; fixedPayoutPerApprovedConversion?: number;
  reversalRatePercent?: number; paidTrafficSpend?: number; contentProductionCost?: number; otherOperatingCost?: number;
}
export interface AffiliateCampaignRoiResult {
  affiliateClicks: number; trackedConversions: number; approvedConversions: number; rejectedConversions: number;
  conversionRatePercent: number; approvalRatePercent: number; averageOrderValue: number; referredSales: number;
  payoutPerApprovedConversion: number; grossCommission: number; reversedCommission: number; netCommission: number;
  paidTrafficSpend: number; contentProductionCost: number; otherOperatingCost: number; totalCampaignCost: number;
  netProfit: number; roiPercent: number | null; commissionRoas: number | null; netEpc: number;
  costPerApprovedConversion: number | null; breakEvenCpc: number | null;
  breakEvenApprovedConversions: number | null; profitMarginPercent: number | null;
}
function nonNegative(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0;
}
function boundedPercent(value: number | undefined): number {
  return Math.min(100, nonNegative(value));
}
/** Evaluates one campaign period; it does not connect to or verify an affiliate network. */
export function calculateAffiliateCampaignRoi(input: AffiliateCampaignRoiInput): AffiliateCampaignRoiResult {
  const affiliateClicks = nonNegative(input.affiliateClicks);
  const trackedConversions = nonNegative(input.conversions);
  const approvalRatePercent = boundedPercent(input.approvalRatePercent);
  const approvedConversions = trackedConversions * approvalRatePercent / 100;
  const rejectedConversions = trackedConversions - approvedConversions;
  const averageOrderValue = nonNegative(input.averageOrderValue);
  const payoutPerApprovedConversion = input.payoutType === 'percentage'
    ? averageOrderValue * boundedPercent(input.commissionRatePercent) / 100
    : nonNegative(input.fixedPayoutPerApprovedConversion);
  const referredSales = approvedConversions * averageOrderValue;
  const grossCommission = approvedConversions * payoutPerApprovedConversion;
  const reversalRate = boundedPercent(input.reversalRatePercent) / 100;
  const reversedCommission = grossCommission * reversalRate;
  const netCommission = grossCommission - reversedCommission;
  const paidTrafficSpend = nonNegative(input.paidTrafficSpend);
  const contentProductionCost = nonNegative(input.contentProductionCost);
  const otherOperatingCost = nonNegative(input.otherOperatingCost);
  const totalCampaignCost = paidTrafficSpend + contentProductionCost + otherOperatingCost;
  const netProfit = netCommission - totalCampaignCost;
  const netPayout = payoutPerApprovedConversion * (1 - reversalRate);
  const nonTrafficCosts = contentProductionCost + otherOperatingCost;
  return {
    affiliateClicks, trackedConversions, approvedConversions, rejectedConversions,
    conversionRatePercent: affiliateClicks > 0 ? trackedConversions / affiliateClicks * 100 : 0,
    approvalRatePercent: trackedConversions > 0 ? approvedConversions / trackedConversions * 100 : 0,
    averageOrderValue, referredSales, payoutPerApprovedConversion, grossCommission, reversedCommission, netCommission,
    paidTrafficSpend, contentProductionCost, otherOperatingCost, totalCampaignCost, netProfit,
    roiPercent: totalCampaignCost > 0 ? netProfit / totalCampaignCost * 100 : null,
    commissionRoas: paidTrafficSpend > 0 ? netCommission / paidTrafficSpend : null,
    netEpc: affiliateClicks > 0 ? netCommission / affiliateClicks : 0,
    costPerApprovedConversion: approvedConversions > 0 ? totalCampaignCost / approvedConversions : null,
    breakEvenCpc: affiliateClicks > 0 ? (netCommission - nonTrafficCosts) / affiliateClicks : null,
    breakEvenApprovedConversions: netPayout > 0 ? Math.ceil(totalCampaignCost / netPayout) : null,
    profitMarginPercent: netCommission > 0 ? netProfit / netCommission * 100 : null,
  };
}
