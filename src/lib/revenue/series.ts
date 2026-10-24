/**
 * Deterministic revenue/click time series (Phase 6).
 *
 * Buckets events by UTC day, compares current vs previous equal windows
 * (7/28/90 days). Money stays per-currency (integer cents, never converted);
 * missing previous-window data yields null changes — never zero-filled.
 */

export interface DatedMoney {
  occurredAt: Date;
  currency: string;
  amountCents: number;
}

export interface DatedCount {
  createdAt: Date;
}

export interface CurrencyWindow {
  currency: string;
  /** Current-window verified revenue. */
  cents: number;
  /** Null when the previous window has no data to compare against. */
  changePct: number | null;
  transactions: number;
}

export interface SeriesComparison {
  days: number;
  range: { start: string; end: string };
  previousRange: { start: string; end: string };
  byCurrency: CurrencyWindow[];
  transactions: number;
  transactionsChangePct: number | null;
  clicks: number;
  clicksChangePct: number | null;
  /** Verified EPC per currency (revenue ÷ clicks), null without both. */
  epc: Array<{ currency: string; epc: number }>;
  /** True when either window has too little data for a fair comparison. */
  limitedData: boolean;
}

function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function pctChange(cur: number, prev: number): number | null {
  if (!Number.isFinite(cur) || !Number.isFinite(prev) || prev <= 0) return null;
  return ((cur - prev) / prev) * 100;
}

/** Split a timestamped list into current vs previous window at `now`. */
function splitWindows<T>(rows: T[], getTime: (r: T) => number, days: number, now: number): { cur: T[]; prev: T[] } {
  const day = 86_400_000;
  const cur: T[] = [];
  const prev: T[] = [];
  for (const r of rows) {
    const age = now - getTime(r);
    if (age < 0 || age >= 2 * days * day) continue; // future or out of range: excluded, not zeroed
    if (age < days * day) cur.push(r);
    else prev.push(r);
  }
  return { cur, prev };
}

export function compareRevenueWindows(
  events: DatedMoney[],
  clicks: DatedCount[],
  days: 7 | 28 | 90,
  now: number = Date.now(),
): SeriesComparison {
  const day = 86_400_000;
  const end = new Date(now);
  const start = new Date(now - (days - 1) * day);
  const prevEnd = new Date(start.getTime() - 1);
  const prevStart = new Date(prevEnd.getTime() - (days - 1) * day);

  const ev = splitWindows(events, (e) => e.occurredAt.getTime(), days, now);
  const cl = splitWindows(clicks, (c) => c.createdAt.getTime(), days, now);

  const sumByCurrency = (list: DatedMoney[]): Map<string, { cents: number; n: number }> => {
    const m = new Map<string, { cents: number; n: number }>();
    for (const e of list) {
      const cur = m.get(e.currency) ?? { cents: 0, n: 0 };
      cur.cents += e.amountCents;
      cur.n += 1;
      m.set(e.currency, cur);
    }
    return m;
  };

  const curMap = sumByCurrency(ev.cur);
  const prevMap = sumByCurrency(ev.prev);
  const currencies = [...new Set([...curMap.keys(), ...prevMap.keys()])].sort();

  const byCurrency: CurrencyWindow[] = currencies.map((currency) => ({
    currency,
    cents: curMap.get(currency)?.cents ?? 0,
    changePct: pctChange(curMap.get(currency)?.cents ?? 0, prevMap.get(currency)?.cents ?? 0),
    transactions: curMap.get(currency)?.n ?? 0,
  }));

  const transactions = ev.cur.length;
  const epc =
    cl.cur.length > 0
      ? [...curMap.entries()]
          .filter(([, v]) => v.cents > 0)
          .map(([currency, v]) => ({ currency, epc: v.cents / 100 / cl.cur.length }))
      : [];

  const limitedData = ev.cur.length + ev.prev.length < 4 && cl.cur.length + cl.prev.length < 10;

  return {
    days,
    range: { start: isoDay(start), end: isoDay(end) },
    previousRange: { start: isoDay(prevStart), end: isoDay(prevEnd) },
    byCurrency,
    transactions,
    transactionsChangePct: pctChange(ev.cur.length, ev.prev.length),
    clicks: cl.cur.length,
    clicksChangePct: pctChange(cl.cur.length, cl.prev.length),
    epc,
    limitedData,
  };
}
