'use client';

import { useState } from 'react';
import { BarChart3, Calculator, RotateCcw } from 'lucide-react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { trackToolEvent } from '@/lib/free-tools/tracking';
import { calculateAffiliateCampaignRoi, type AffiliateCampaignRoiInput, type AffiliateCampaignRoiResult, type AffiliatePayoutType } from '@/lib/free-tools/affiliate-roi-calculator';

type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'CAD' | 'AUD';
const currencies: CurrencyCode[] = ['USD', 'EUR', 'GBP', 'CAD', 'AUD'];
const inputClass = 'mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary/50 focus:ring-2 focus:ring-primary/15';
const labelClass = 'text-sm font-medium text-foreground';
function numberValue(value: string): number { const parsed = Number(value); return Number.isFinite(parsed) ? Math.max(0, parsed) : 0; }
function money(value: number, currency: CurrencyCode): string {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(value);
}
function NumberField({ id, label, value, onChange, help, step = 'any', max }: {
  id: string; label: string; value: string; onChange: (value: string) => void; help?: string; step?: string; max?: number;
}) {
  return <div><label className={labelClass} htmlFor={id}>{label}</label>
    <input id={id} type="number" inputMode="decimal" min={0} max={max} step={step} value={value}
      onChange={(event) => onChange(event.target.value)} className={inputClass} />
    {help && <p className="mt-1 text-xs leading-5 text-muted-foreground">{help}</p>}</div>;
}
function MetricCard({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return <div className="rounded-2xl border border-border bg-card/70 p-4">
    <p className="text-xs font-medium text-muted-foreground">{label}</p>
    <p className="mt-2 text-xl font-bold tracking-tight text-foreground sm:text-2xl">{value}</p>
    {detail && <p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p>}</div>;
}
export function AffiliateRoiCalculator() {
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [payoutType, setPayoutType] = useState<AffiliatePayoutType>('percentage');
  const [clicks, setClicks] = useState('2400'); const [conversions, setConversions] = useState('72');
  const [approvalRate, setApprovalRate] = useState('85'); const [averageOrderValue, setAverageOrderValue] = useState('80');
  const [commissionRate, setCommissionRate] = useState('12'); const [fixedPayout, setFixedPayout] = useState('9.60');
  const [reversalRate, setReversalRate] = useState('5'); const [trafficSpend, setTrafficSpend] = useState('250');
  const [contentCost, setContentCost] = useState('100'); const [otherCost, setOtherCost] = useState('25');
  const [result, setResult] = useState<AffiliateCampaignRoiResult | null>(null); const [error, setError] = useState('');

  function getInput(): AffiliateCampaignRoiInput {
    return {
      affiliateClicks: numberValue(clicks), conversions: numberValue(conversions),
      approvalRatePercent: numberValue(approvalRate), payoutType,
      averageOrderValue: numberValue(averageOrderValue), commissionRatePercent: numberValue(commissionRate),
      fixedPayoutPerApprovedConversion: numberValue(fixedPayout), reversalRatePercent: numberValue(reversalRate),
      paidTrafficSpend: numberValue(trafficSpend), contentProductionCost: numberValue(contentCost),
      otherOperatingCost: numberValue(otherCost),
    };
  }
  function calculate() {
    setError('');
    const rates = [numberValue(approvalRate), numberValue(reversalRate), ...(payoutType === 'percentage' ? [numberValue(commissionRate)] : [])];
    if (rates.some((value) => value > 100)) { setError('Approval, reversal, and commission percentages must be between 0 and 100.'); return; }
    if (numberValue(conversions) > numberValue(clicks)) { setError('Tracked conversions cannot be greater than affiliate clicks. Check that both figures use the same reporting period.'); return; }
    setResult(calculateAffiliateCampaignRoi(getInput()));
    trackToolEvent('affiliate-roi-calculator', 'tool_run');
  }
  function reset() {
    setCurrency('USD'); setPayoutType('percentage'); setClicks('2400'); setConversions('72'); setApprovalRate('85');
    setAverageOrderValue('80'); setCommissionRate('12'); setFixedPayout('9.60'); setReversalRate('5');
    setTrafficSpend('250'); setContentCost('100'); setOtherCost('25'); setResult(null); setError('');
  }

  return <FreeToolLayout><div className="space-y-8">
    <header className="mx-auto max-w-3xl text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">Free Affiliate Marketing Tool</p>
      <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-balance sm:text-4xl md:text-5xl">Affiliate Campaign <span className="text-gradient">ROI Calculator</span></h1>
      <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">Measure campaign profitability from clicks, approved conversions, commission reversals, paid traffic, and operating costs. Use your own reporting figures; nothing is sent to an affiliate network.</p>
    </header>
    <section className="rounded-3xl border border-border bg-card/60 p-5 shadow-sm sm:p-7">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4"><div>
        <h2 className="text-lg font-bold tracking-tight text-foreground">Campaign performance</h2>
        <p className="mt-1 text-sm text-muted-foreground">Enter figures from the same reporting period and use approved conversions when your network provides them.</p>
      </div><span className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">Runs locally in your browser</span></div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div><label htmlFor="affiliate-roi-currency" className={labelClass}>Display currency</label>
          <select id="affiliate-roi-currency" value={currency} onChange={(event) => setCurrency(event.target.value as CurrencyCode)} className={inputClass}>
            {currencies.map((code) => <option key={code} value={code}>{code}</option>)}</select></div>
        <NumberField id="affiliate-roi-clicks" label="Affiliate clicks" value={clicks} onChange={setClicks} step="1" />
        <NumberField id="affiliate-roi-conversions" label="Tracked conversions" value={conversions} onChange={setConversions} step="1" help="Sales, leads, or actions shown in your affiliate report." />
        <NumberField id="affiliate-roi-approval" label="Conversion approval rate (%)" value={approvalRate} onChange={setApprovalRate} max={100} step="0.1" help="Share of tracked conversions expected to be approved." />
        <NumberField id="affiliate-roi-reversal" label="Refund / commission reversal rate (%)" value={reversalRate} onChange={setReversalRate} max={100} step="0.1" help="Estimated share of gross commission later reversed or refunded." />
        <div><label htmlFor="affiliate-roi-payout-type" className={labelClass}>Commission calculation</label>
          <select id="affiliate-roi-payout-type" value={payoutType} onChange={(event) => { setPayoutType(event.target.value as AffiliatePayoutType); setResult(null); }} className={inputClass}>
            <option value="percentage">Percentage of referred sale</option><option value="fixed">Fixed payout per approved conversion</option></select></div>
        <NumberField id="affiliate-roi-order-value" label={'Average referred sale (' + currency + ')'} value={averageOrderValue} onChange={setAverageOrderValue} step="0.01" help="Used to estimate referred sales and percentage-based commissions." />
        {payoutType === 'percentage' ? <NumberField id="affiliate-roi-commission-rate" label="Commission rate (%)" value={commissionRate} onChange={setCommissionRate} max={100} step="0.1" />
          : <NumberField id="affiliate-roi-fixed-payout" label={'Payout per approved conversion (' + currency + ')'} value={fixedPayout} onChange={setFixedPayout} step="0.01" />}
      </div>
      <div className="mt-7"><h3 className="text-sm font-semibold text-foreground">Campaign costs</h3>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <NumberField id="affiliate-roi-traffic" label={'Paid traffic spend (' + currency + ')'} value={trafficSpend} onChange={setTrafficSpend} step="0.01" help="Advertising or other paid acquisition cost." />
          <NumberField id="affiliate-roi-content" label={'Content production cost (' + currency + ')'} value={contentCost} onChange={setContentCost} step="0.01" help="Writing, design, video, or production costs for this period." />
          <NumberField id="affiliate-roi-other" label={'Other operating costs (' + currency + ')'} value={otherCost} onChange={setOtherCost} step="0.01" help="Tools, software, or campaign overhead allocated to this period." />
        </div>
      </div>
      {error && <p role="alert" className="mt-5 rounded-xl border border-rose-500/20 bg-rose-500/5 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">{error}</p>}
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" onClick={calculate} className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"><Calculator className="h-4 w-4" /> Calculate campaign ROI</button>
        <button type="button" onClick={reset} className="inline-flex items-center gap-2 rounded-xl border border-border bg-background px-4 py-3 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"><RotateCcw className="h-4 w-4" /> Reset</button>
      </div>
    </section>
    {result && <section className="space-y-4" aria-live="polite">
      <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Campaign result</p>
        <h2 className="mt-1 flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground"><BarChart3 className="h-5 w-5 text-brand" /> Profitability summary</h2>
        <p className="mt-1 text-sm text-muted-foreground">Based on the figures and reporting period you entered.</p></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Net campaign profit" value={money(result.netProfit, currency)} detail="Net commission minus all campaign costs." />
        <MetricCard label="Campaign ROI" value={result.roiPercent === null ? 'Not available' : result.roiPercent.toFixed(1) + '%'} detail="Net profit divided by total campaign costs." />
        <MetricCard label="Net commission" value={money(result.netCommission, currency)} detail="After estimated refunds and commission reversals." />
        <MetricCard label="Break-even CPC" value={result.breakEvenCpc === null ? 'Not available' : money(result.breakEvenCpc, currency)} detail="Maximum paid cost per click after non-traffic costs." />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Net earnings per click" value={money(result.netEpc, currency)} />
        <MetricCard label="Commission ROAS" value={result.commissionRoas === null ? 'Not available' : result.commissionRoas.toFixed(2) + '×'} detail="Net commission divided by paid traffic spend." />
        <MetricCard label="Cost per approved conversion" value={result.costPerApprovedConversion === null ? 'Not available' : money(result.costPerApprovedConversion, currency)} />
        <MetricCard label="Break-even approved conversions" value={result.breakEvenApprovedConversions === null ? 'Not available' : result.breakEvenApprovedConversions.toLocaleString()} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Approved conversions" value={result.approvedConversions.toLocaleString(undefined, { maximumFractionDigits: 1 })} detail={result.rejectedConversions.toLocaleString(undefined, { maximumFractionDigits: 1 }) + ' estimated not approved'} />
        <MetricCard label="Conversion rate" value={result.conversionRatePercent.toFixed(2) + '%'} detail="Tracked conversions divided by affiliate clicks." />
        <MetricCard label="Referred sales value" value={money(result.referredSales, currency)} />
        <MetricCard label="Commission reversed" value={money(result.reversedCommission, currency)} />
      </div>
      <div className="rounded-2xl border border-border bg-muted/20 p-4 text-sm leading-6 text-muted-foreground">
        <p className="font-semibold text-foreground">How to read these figures</p>
        <p className="mt-1">ROI includes paid traffic, content production, and other operating costs. Commission ROAS uses paid traffic spend only, so it is not the same as ROI. Break-even CPC subtracts non-traffic costs before estimating the maximum traffic cost per click. Actual payouts depend on final network approval, attribution, refund, and reversal rules.</p>
      </div>
      <p className="text-xs text-muted-foreground">Results reflect the last calculation. Recalculate after changing your inputs.</p>
    </section>}
  </div></FreeToolLayout>;
}
