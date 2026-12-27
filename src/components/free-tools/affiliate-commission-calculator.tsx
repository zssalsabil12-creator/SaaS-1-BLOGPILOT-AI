'use client';

import { useState } from 'react';
import { Calculator, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { ToolResultCTA } from '@/components/free-tools/tool-result-cta';
import { trackToolEvent } from '@/lib/free-tools/tracking';
import {
  calculateAffiliateOffer,
  type AffiliateCalculationResult,
  type AffiliateCommissionModel,
  type AffiliateOfferInput,
} from '@/lib/free-tools/affiliate-calculator';

type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'CAD' | 'AUD';
type SavedOffer = { id: string; name: string; model: AffiliateCommissionModel; currency: CurrencyCode; result: AffiliateCalculationResult };

const MODELS: { value: AffiliateCommissionModel; label: string; description: string }[] = [
  { value: 'cps', label: 'CPS — Commission per sale', description: 'A percentage of the referred order value.' },
  { value: 'cpl', label: 'CPL — Cost per lead', description: 'A fixed payout for each qualified lead.' },
  { value: 'cpa', label: 'CPA — Cost per action', description: 'A fixed payout for each approved action.' },
  { value: 'cpi', label: 'CPI — Cost per install', description: 'A fixed payout for each eligible app install.' },
  { value: 'cpc', label: 'CPC — Cost per click', description: 'A payout for each qualifying affiliate click.' },
  { value: 'recurring', label: 'Recurring subscription', description: 'A percentage of a monthly subscription over time.' },
  { value: 'revenue-share', label: 'Revenue share', description: 'A percentage of the referred customer’s monthly revenue.' },
  { value: 'hybrid', label: 'Hybrid commission', description: 'A one-time bounty plus a recurring commission.' },
];
const CURRENCIES: CurrencyCode[] = ['USD', 'EUR', 'GBP', 'CAD', 'AUD'];
const inputClass = 'mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary/50 focus:ring-2 focus:ring-primary/15';
const labelClass = 'text-sm font-medium text-foreground';

function numberValue(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}
function money(value: number, currency: CurrencyCode): string {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(value);
}
function modelLabel(model: AffiliateCommissionModel): string {
  return MODELS.find((item) => item.value === model)?.label ?? model;
}
function NumberField({ id, label, value, onChange, help, min = 0, max, step = 'any' }: {
  id: string; label: string; value: string; onChange: (value: string) => void; help?: string; min?: number; max?: number; step?: string;
}) {
  return (
    <div>
      <label className={labelClass} htmlFor={id}>{label}</label>
      <input id={id} type="number" inputMode="decimal" min={min} max={max} step={step} value={value}
        onChange={(event) => onChange(event.target.value)} className={inputClass} />
      {help && <p className="mt-1 text-xs leading-5 text-muted-foreground">{help}</p>}
    </div>
  );
}
function MetricCard({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card/70 p-4">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-2 text-xl font-bold tracking-tight text-foreground sm:text-2xl">{value}</p>
      {detail && <p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p>}
    </div>
  );
}

export function AffiliateCommissionCalculator() {
  const [offerName, setOfferName] = useState('Offer A');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [model, setModel] = useState<AffiliateCommissionModel>('recurring');
  const [visits, setVisits] = useState('10000');
  const [clickRate, setClickRate] = useState('8');
  const [conversionRate, setConversionRate] = useState('3');
  const [trafficSpend, setTrafficSpend] = useState('0');
  const [fixedPayout, setFixedPayout] = useState('20');
  const [payoutPerClick, setPayoutPerClick] = useState('0.50');
  const [orderValue, setOrderValue] = useState('99');
  const [commissionRate, setCommissionRate] = useState('30');
  const [monthlyValue, setMonthlyValue] = useState('49');
  const [monthlyRevenue, setMonthlyRevenue] = useState('200');
  const [hybridBonus, setHybridBonus] = useState('10');
  const [months, setMonths] = useState('12');
  const [churn, setChurn] = useState('5');
  const [currentOffer, setCurrentOffer] = useState<SavedOffer | null>(null);
  const [comparison, setComparison] = useState<SavedOffer[]>([]);
  const [error, setError] = useState('');

  const recurring = model === 'recurring' || model === 'revenue-share' || model === 'hybrid';
  const selectedModel = MODELS.find((item) => item.value === model)!;

  function getInput(): AffiliateOfferInput {
    return {
      model,
      monthlyVisits: numberValue(visits),
      affiliateClickRatePercent: numberValue(clickRate),
      conversionRatePercent: numberValue(conversionRate),
      trafficSpendPerMonth: numberValue(trafficSpend),
      fixedPayout: numberValue(fixedPayout),
      payoutPerClick: numberValue(payoutPerClick),
      averageOrderValue: numberValue(orderValue),
      commissionRatePercent: numberValue(commissionRate),
      monthlyCustomerValue: numberValue(monthlyValue),
      averageMonthlyCustomerRevenue: numberValue(monthlyRevenue),
      hybridBonusPerAction: numberValue(hybridBonus),
      projectionMonths: numberValue(months),
      monthlyChurnPercent: numberValue(churn),
    };
  }

  function calculateCurrent(): SavedOffer | null {
    setError('');
    const percentagesToValidate = [
      numberValue(clickRate),
      ...(model !== 'cpc' ? [numberValue(conversionRate)] : []),
      ...(['cps', 'recurring', 'revenue-share', 'hybrid'].includes(model) ? [numberValue(commissionRate)] : []),
      ...(recurring ? [numberValue(churn)] : []),
    ];
    if (percentagesToValidate.some((value) => value > 100)) {
      setError('Percentage values must be between 0 and 100.');
      return null;
    }
    if (numberValue(visits) <= 0) {
      setError('Enter estimated monthly website visits greater than zero.');
      return null;
    }
    const offer: SavedOffer = {
      id: 'current',
      name: offerName.trim() || 'Current offer',
      model,
      currency,
      result: calculateAffiliateOffer(getInput()),
    };
    setCurrentOffer(offer);
    trackToolEvent('affiliate-commission-calculator', 'tool_run');
    return offer;
  }

  function addToComparison() {
    setError('');
    if (comparison.length >= 3) {
      setError('Compare up to three offers at a time. Remove one before adding another.');
      return;
    }
    if (comparison.length > 0 && comparison[0].currency !== currency) {
      setError('Use the same display currency for every offer in one comparison. No exchange-rate conversion is applied.');
      return;
    }
    const offer = calculateCurrent();
    if (offer) setComparison((items) => [...items, { ...offer, id: `${Date.now()}-${items.length}` }]);
  }

  function resetForm() {
    setOfferName('Offer A'); setCurrency('USD'); setModel('recurring'); setVisits('10000'); setClickRate('8');
    setConversionRate('3'); setTrafficSpend('0'); setFixedPayout('20'); setPayoutPerClick('0.50');
    setOrderValue('99'); setCommissionRate('30'); setMonthlyValue('49'); setMonthlyRevenue('200');
    setHybridBonus('10'); setMonths('12'); setChurn('5'); setCurrentOffer(null); setError('');
  }

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <header className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">Free Affiliate Marketing Tool</p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-balance sm:text-4xl md:text-5xl">
            Affiliate Commission <span className="text-gradient">Calculator</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Estimate commissions across CPS, CPL, CPA, CPI, CPC, recurring, revenue-share, and hybrid programs. Compare offer economics using your own traffic and conversion assumptions.
          </p>
        </header>

        <section className="rounded-3xl border border-border bg-card/60 p-5 shadow-sm sm:p-7">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-foreground">Offer assumptions</h2>
              <p className="mt-1 text-sm text-muted-foreground">Use the terms published by the affiliate program and your own analytics where available.</p>
            </div>
            <span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">Runs locally in your browser</span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="affiliate-offer-name" className={labelClass}>Offer name</label>
              <input id="affiliate-offer-name" value={offerName} maxLength={60} onChange={(e) => setOfferName(e.target.value)} placeholder="e.g. Project management SaaS" className={inputClass} />
            </div>
            <div>
              <label htmlFor="affiliate-currency" className={labelClass}>Display currency</label>
              <select id="affiliate-currency" value={currency} onChange={(e) => setCurrency(e.target.value as CurrencyCode)} className={inputClass}>
                {CURRENCIES.map((code) => <option key={code} value={code}>{code}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="affiliate-model" className={labelClass}>Commission model</label>
              <select id="affiliate-model" value={model} onChange={(e) => { setModel(e.target.value as AffiliateCommissionModel); setCurrentOffer(null); }} className={inputClass}>
                {MODELS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{selectedModel.description}</p>
            </div>
          </div>

          <div className="mt-6">
            <h3 className="text-sm font-semibold text-foreground">Traffic and acquisition assumptions</h3>
            <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <NumberField id="affiliate-visits" label="Monthly website visits" value={visits} onChange={setVisits} step="1" />
              <NumberField id="affiliate-click-rate" label="Affiliate link click rate (%)" value={clickRate} onChange={setClickRate} max={100} step="0.1" help="Share of website visits that click an affiliate link." />
              {model !== 'cpc' && <NumberField id="affiliate-conversion-rate" label="Click-to-action conversion (%)" value={conversionRate} onChange={setConversionRate} max={100} step="0.1" help="Share of affiliate clicks that become an eligible action." />}
              <NumberField id="affiliate-traffic-spend" label={`Monthly traffic cost (${currency})`} value={trafficSpend} onChange={setTrafficSpend} step="0.01" help="Acquisition spend for this one-month referral cohort." />
            </div>
          </div>

          <div className="mt-6 rounded-2xl border border-border bg-muted/20 p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-foreground">Commission terms</h3>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              {model === 'cps' && <>
                <NumberField id="affiliate-order-value" label={`Average order value (${currency})`} value={orderValue} onChange={setOrderValue} step="0.01" />
                <NumberField id="affiliate-commission-rate" label="Commission rate (%)" value={commissionRate} onChange={setCommissionRate} max={100} step="0.1" />
              </>}
              {(model === 'cpl' || model === 'cpa' || model === 'cpi') && <NumberField id="affiliate-fixed-payout" label={`Payout per approved action (${currency})`} value={fixedPayout} onChange={setFixedPayout} step="0.01" help="Use the program’s approved-lead, action, or install payout." />}
              {model === 'cpc' && <NumberField id="affiliate-payout-per-click" label={`Payout per qualifying click (${currency})`} value={payoutPerClick} onChange={setPayoutPerClick} step="0.001" />}
              {(model === 'recurring' || model === 'revenue-share') && <>
                <NumberField id="affiliate-monthly-value" label={model === 'recurring' ? `Monthly subscription value (${currency})` : `Average monthly customer revenue (${currency})`} value={model === 'recurring' ? monthlyValue : monthlyRevenue} onChange={model === 'recurring' ? setMonthlyValue : setMonthlyRevenue} step="0.01" />
                <NumberField id="affiliate-recurring-rate" label={model === 'recurring' ? 'Recurring commission rate (%)' : 'Revenue share rate (%)'} value={commissionRate} onChange={setCommissionRate} max={100} step="0.1" />
              </>}
              {model === 'hybrid' && <>
                <NumberField id="affiliate-hybrid-bonus" label={`One-time bonus per action (${currency})`} value={hybridBonus} onChange={setHybridBonus} step="0.01" />
                <NumberField id="affiliate-hybrid-value" label={`Monthly subscription value (${currency})`} value={monthlyValue} onChange={setMonthlyValue} step="0.01" />
                <NumberField id="affiliate-hybrid-rate" label="Recurring commission rate (%)" value={commissionRate} onChange={setCommissionRate} max={100} step="0.1" />
              </>}
              {recurring && <>
                <NumberField id="affiliate-projection-months" label="Projection period (months)" value={months} onChange={setMonths} min={1} max={60} step="1" help="The calculator caps this scenario at 60 months." />
                <NumberField id="affiliate-monthly-churn" label="Estimated monthly customer churn (%)" value={churn} onChange={setChurn} max={100} step="0.1" help="Used only for recurring commission estimates." />
              </>}
            </div>
          </div>

          {error && <p role="alert" className="mt-4 rounded-xl border border-rose-500/20 bg-rose-500/5 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">{error}</p>}
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={calculateCurrent} className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"><Calculator className="h-4 w-4" /> Calculate commission</button>
            <button type="button" onClick={addToComparison} disabled={comparison.length >= 3} className="inline-flex items-center gap-2 rounded-xl border border-border bg-background px-5 py-3 text-sm font-semibold text-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"><Plus className="h-4 w-4" /> Add to comparison ({comparison.length}/3)</button>
            <button type="button" onClick={resetForm} className="inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"><RotateCcw className="h-4 w-4" /> Reset form</button>
          </div>
        </section>

        {currentOffer && <section className="space-y-4" aria-live="polite">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Calculation result</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-foreground">{currentOffer.name}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{modelLabel(currentOffer.model)} · {currentOffer.result.affiliateClicks.toLocaleString(undefined, { maximumFractionDigits: 1 })} estimated affiliate clicks per month</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard label="First-month commission" value={money(currentOffer.result.firstMonthCommission, currentOffer.currency)} detail="From one month of estimated traffic." />
            <MetricCard label="Projected cohort commission" value={money(currentOffer.result.projectedCommission, currentOffer.currency)} detail={`One month’s referrals over up to ${currentOffer.result.projectionMonths} months.`} />
            <MetricCard label="Projected EPC" value={money(currentOffer.result.projectedEpc, currentOffer.currency)} detail="Projected commission per affiliate click." />
            <MetricCard label="Projected RPM" value={money(currentOffer.result.projectedRpm, currentOffer.currency)} detail="Projected commission per 1,000 website visits." />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <MetricCard label="Estimated eligible actions" value={currentOffer.result.eligibleActions.toLocaleString(undefined, { maximumFractionDigits: 1 })} />
            <MetricCard label="Break-even acquisition cost per affiliate click" value={money(currentOffer.result.projectedBreakEvenCpc, currentOffer.currency)} detail="Before other operating costs, based on this scenario." />
            <MetricCard label="Projected net after traffic cost" value={money(currentOffer.result.projectedNet, currentOffer.currency)} detail={currentOffer.result.projectedRoiPercent === null ? 'Add traffic spend to estimate ROI.' : `Scenario ROI: ${currentOffer.result.projectedRoiPercent.toFixed(1)}%.`} />
          </div>
          <p className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs leading-6 text-muted-foreground">
            For recurring models, projected cohort commission applies the monthly churn assumption to one month of referrals. The same one-month traffic cost is deducted once. Actual commissions depend on each program’s attribution, approval, cancellation, refund, cap, and payout rules.
          </p>
          <p className="text-xs text-muted-foreground">Results use the inputs from the last calculation. Recalculate after changing assumptions.</p>
        </section>}

        {comparison.length > 0 && <section className="rounded-3xl border border-border bg-card/60 p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-xl font-bold tracking-tight text-foreground">Offer comparison</h2><p className="mt-1 text-sm text-muted-foreground">Compare up to three offers using the same display currency.</p></div>
            <button type="button" onClick={() => setComparison([])} className="text-xs font-medium text-muted-foreground hover:text-foreground">Clear comparison</button>
          </div>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead><tr className="border-b border-border text-xs text-muted-foreground">
                <th className="py-3 pr-4 font-semibold">Offer</th><th className="py-3 pr-4 font-semibold">First month</th><th className="py-3 pr-4 font-semibold">Projected cohort</th><th className="py-3 pr-4 font-semibold">Projected EPC</th><th className="py-3 pr-4 font-semibold">Break-even CPC</th><th className="py-3 text-right font-semibold"> </th>
              </tr></thead>
              <tbody>{comparison.map((offer) => <tr key={offer.id} className="border-b border-border/70 last:border-0">
                <td className="py-4 pr-4"><p className="font-semibold text-foreground">{offer.name}</p><p className="mt-1 text-xs text-muted-foreground">{modelLabel(offer.model)} · {offer.currency}</p></td>
                <td className="py-4 pr-4 font-medium tabular-nums">{money(offer.result.firstMonthCommission, offer.currency)}</td>
                <td className="py-4 pr-4 font-medium tabular-nums">{money(offer.result.projectedCommission, offer.currency)}</td>
                <td className="py-4 pr-4 tabular-nums">{money(offer.result.projectedEpc, offer.currency)}</td>
                <td className="py-4 pr-4 tabular-nums">{money(offer.result.projectedBreakEvenCpc, offer.currency)}</td>
                <td className="py-4 text-right"><button type="button" onClick={() => setComparison((items) => items.filter((item) => item.id !== offer.id))} aria-label={`Remove ${offer.name} from comparison`} className="rounded-lg p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"><Trash2 className="h-4 w-4" /></button></td>
              </tr>)}</tbody>
            </table>
          </div>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">Comparison stays in this page session. It is not uploaded or saved to an account.</p>
        </section>}

        <section className="rounded-2xl border border-border bg-muted/20 p-5 sm:p-6">
          <h2 className="text-lg font-bold text-foreground">How the affiliate commission calculator works</h2>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <div><h3 className="text-sm font-semibold text-foreground">1. Estimate the traffic funnel</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">Website visits × affiliate-link click rate = affiliate clicks. For CPS, CPL, CPA, CPI, recurring, revenue-share, and hybrid offers, affiliate clicks × click-to-action conversion rate = eligible actions. CPC applies its payout to qualifying clicks.</p></div>
            <div><h3 className="text-sm font-semibold text-foreground">2. Apply the commission terms</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">One-time payouts use the stated rate or fixed amount. Recurring and revenue-share models estimate paid periods using the selected monthly churn and projection window.</p></div>
          </div>
          <div className="mt-4 rounded-xl border border-border bg-background/70 p-4"><h3 className="text-sm font-semibold text-foreground">EPC, RPM and break-even CPC</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">EPC is estimated commission divided by affiliate clicks. RPM is estimated commission per 1,000 website visits. Break-even CPC is the maximum average cost per affiliate click the selected scenario could support before other operating costs.</p></div>
          <p className="mt-4 text-xs leading-6 text-muted-foreground">This is an educational scenario tool, not a guarantee of earnings or a financial forecast. Calculations run in your browser; entered values are not sent to BlogPilot.</p>
        </section>

        {currentOffer && <ToolResultCTA tool="affiliate-commission-calculator" resultSummary="Your affiliate commission scenario is ready. Review assumptions, compare offers, and plan the content or campaign you can realistically support." />}
      </div>
    </FreeToolLayout>
  );
}
