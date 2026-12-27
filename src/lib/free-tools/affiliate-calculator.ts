export type AffiliateCommissionModel = 'cps' | 'cpl' | 'cpa' | 'cpi' | 'cpc' | 'recurring' | 'revenue-share' | 'hybrid';

export interface AffiliateOfferInput {
  model: AffiliateCommissionModel;
  monthlyVisits: number;
  affiliateClickRatePercent: number;
  conversionRatePercent: number;
  trafficSpendPerMonth?: number;
  fixedPayout?: number;
  payoutPerClick?: number;
  averageOrderValue?: number;
  commissionRatePercent?: number;
  monthlyCustomerValue?: number;
  averageMonthlyCustomerRevenue?: number;
  hybridBonusPerAction?: number;
  projectionMonths?: number;
  monthlyChurnPercent?: number;
}

export interface AffiliateCalculationResult {
  monthlyVisits: number;
  affiliateClicks: number;
  eligibleActions: number;
  projectionMonths: number;
  expectedPaidMonths: number;
  firstMonthCommission: number;
  projectedCommission: number;
  trafficSpend: number;
  firstMonthNet: number;
  projectedNet: number;
  firstMonthEpc: number;
  projectedEpc: number;
  firstMonthRpm: number;
  projectedRpm: number;
  firstMonthBreakEvenCpc: number;
  projectedBreakEvenCpc: number;
  firstMonthRoiPercent: number | null;
  projectedRoiPercent: number | null;
}

function nonNegative(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0;
}
function boundedPercent(value: number | undefined): number {
  return Math.min(100, nonNegative(value));
}
function boundedMonths(value: number | undefined): number {
  return Math.min(60, Math.max(1, Math.round(nonNegative(value) || 1)));
}
function retainedMonths(months: number, churnPercent: number | undefined): number {
  const retentionRate = 1 - boundedPercent(churnPercent) / 100;
  let total = 0;
  for (let month = 0; month < months; month += 1) total += retentionRate ** month;
  return total;
}

/**
 * Models one month of traffic as a single referral cohort.
 * Recurring scenarios use a simple constant monthly-churn assumption.
 * Actual approved commissions depend on each affiliate program's rules.
 */
export function calculateAffiliateOffer(input: AffiliateOfferInput): AffiliateCalculationResult {
  const monthlyVisits = nonNegative(input.monthlyVisits);
  const affiliateClicks = monthlyVisits * boundedPercent(input.affiliateClickRatePercent) / 100;
  const eligibleActions = input.model === 'cpc'
    ? affiliateClicks
    : affiliateClicks * boundedPercent(input.conversionRatePercent) / 100;
  const months = boundedMonths(input.projectionMonths);
  const paidMonths = retainedMonths(months, input.monthlyChurnPercent);
  const rate = boundedPercent(input.commissionRatePercent) / 100;

  let firstPayoutPerAction = 0;
  let projectedPayoutPerAction = 0;

  switch (input.model) {
    case 'cps':
      firstPayoutPerAction = nonNegative(input.averageOrderValue) * rate;
      projectedPayoutPerAction = firstPayoutPerAction;
      break;
    case 'cpl':
    case 'cpa':
    case 'cpi':
      firstPayoutPerAction = nonNegative(input.fixedPayout);
      projectedPayoutPerAction = firstPayoutPerAction;
      break;
    case 'cpc':
      firstPayoutPerAction = nonNegative(input.payoutPerClick);
      projectedPayoutPerAction = firstPayoutPerAction;
      break;
    case 'recurring':
      firstPayoutPerAction = nonNegative(input.monthlyCustomerValue) * rate;
      projectedPayoutPerAction = firstPayoutPerAction * paidMonths;
      break;
    case 'revenue-share':
      firstPayoutPerAction = nonNegative(input.averageMonthlyCustomerRevenue) * rate;
      projectedPayoutPerAction = firstPayoutPerAction * paidMonths;
      break;
    case 'hybrid': {
      const recurringPart = nonNegative(input.monthlyCustomerValue) * rate;
      firstPayoutPerAction = nonNegative(input.hybridBonusPerAction) + recurringPart;
      projectedPayoutPerAction = nonNegative(input.hybridBonusPerAction) + recurringPart * paidMonths;
      break;
    }
    default: {
      const exhaustive: never = input.model;
      throw new Error(`Unsupported commission model: ${exhaustive}`);
    }
  }

  const firstMonthCommission = eligibleActions * firstPayoutPerAction;
  const projectedCommission = eligibleActions * projectedPayoutPerAction;
  const trafficSpend = nonNegative(input.trafficSpendPerMonth);
  const firstMonthNet = firstMonthCommission - trafficSpend;
  const projectedNet = projectedCommission - trafficSpend;

  return {
    monthlyVisits,
    affiliateClicks,
    eligibleActions,
    projectionMonths: months,
    expectedPaidMonths: paidMonths,
    firstMonthCommission,
    projectedCommission,
    trafficSpend,
    firstMonthNet,
    projectedNet,
    firstMonthEpc: affiliateClicks > 0 ? firstMonthCommission / affiliateClicks : 0,
    projectedEpc: affiliateClicks > 0 ? projectedCommission / affiliateClicks : 0,
    firstMonthRpm: monthlyVisits > 0 ? firstMonthCommission / monthlyVisits * 1_000 : 0,
    projectedRpm: monthlyVisits > 0 ? projectedCommission / monthlyVisits * 1_000 : 0,
    firstMonthBreakEvenCpc: affiliateClicks > 0 ? firstMonthCommission / affiliateClicks : 0,
    projectedBreakEvenCpc: affiliateClicks > 0 ? projectedCommission / affiliateClicks : 0,
    firstMonthRoiPercent: trafficSpend > 0 ? firstMonthNet / trafficSpend * 100 : null,
    projectedRoiPercent: trafficSpend > 0 ? projectedNet / trafficSpend * 100 : null,
  };
}
