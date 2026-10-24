'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, RefreshCw, Upload, ShieldCheck, Calculator, TrendingUp, TrendingDown, AlertTriangle, Scale, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { RevenueAnalytics } from '@/lib/growth/revenue-analytics';
import { RecoveryBriefDialog } from './recovery-brief-dialog';
import { InlineError, StatSkeleton, IntelligenceLoopBreadCrumb, PageHeader } from './dashboard-primitives';

interface AdvancedTrend {
  days: number;
  range: { start: string; end: string };
  byCurrency: Array<{ currency: string; cents: number; changePct: number | null; transactions: number }>;
  transactions: number;
  transactionsChangePct: number | null;
  clicks: number;
  clicksChangePct: number | null;
  epc: Array<{ currency: string; epc: number }>;
  limitedData: boolean;
}

interface AtRiskRow {
  articleId: string;
  title: string;
  severity: 'severe' | 'moderate' | 'monetizing' | 'healthy';
  priority: string;
  atRisk: { currency: string; cents: number; formatted: string } | null;
  signals: string[];
}

interface Mover {
  articleId: string;
  title: string;
  changePct: number;
}

interface Advanced {
  trend: AdvancedTrend;
  atRisk: AtRiskRow[];
  growers: Mover[];
  decliners: Mover[];
  quality: { worst: string | null; partialSharePct: number | null; multiCurrency: boolean; gscFreshnessDays: number | null; warnings: string[] };
}

interface Reconcile {
  days: number;
  clicksWithoutRevenue: Array<{ kind: string; id: string; label: string; clicks: number; note: string }>;
  revenueWithoutClicks: Array<{ id: string; label: string; amount: { currency: string; formatted: string }; note: string }>;
  qualityBreakdown: Record<string, number>;
  notes: string[];
}

interface AiDiagnosis {
  summary: string;
  likelyContributors: string[];
  aiPowered: boolean;
}

interface ImportPreview {
  total: number;
  valid: Array<{ index: number; currency: string; amountCents: number; occurredAt: string }>;
  invalid: Array<{ index: number; errors: string[] }>;
  duplicates: Array<{ index: number; externalId: string }>;
}

/** Minimal CSV parser (quotes + commas + newlines). Client-side only. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

const EXPECTED = ['date', 'campaign', 'link', 'article', 'externalid', 'currency', 'amount', 'note'];

export function RevenueAnalyticsPage() {
  const [data, setData] = useState<RevenueAnalytics | null>(null);
  const [advanced, setAdvanced] = useState<Advanced | null>(null);
  const [reconcile, setReconcile] = useState<Reconcile | null>(null);
  const [diagnosis, setDiagnosis] = useState<AiDiagnosis | null>(null);
  const [days, setDays] = useState('30');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [briefFor, setBriefFor] = useState<{ articleId: string; title: string } | null>(null);
  const [diagnosing, setDiagnosing] = useState(false);

  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async (signal?: AbortSignal, d = '30', withDiagnosis = false) => {
    setLoading(true);
    setError(null);
    try {
      const [revRes, recRes] = await Promise.all([
        fetch(`/api/growth/revenue?days=${d}${withDiagnosis ? '&explain=1' : ''}`, { signal }),
        fetch(`/api/revenue/reconcile?days=${d === '7' ? '7' : d === '90' ? '90' : '28'}`, { signal }),
      ]);
      const json = await revRes.json();
      if (!revRes.ok || !json.ok) throw new Error(json?.error || 'Failed to load revenue');
      setData(json.data as RevenueAnalytics);
      setAdvanced((json.data as { advanced?: Advanced }).advanced ?? null);
      if (withDiagnosis) setDiagnosis((json.data as { aiDiagnosis?: AiDiagnosis }).aiDiagnosis ?? null);
      const recJson = await recRes.json().catch(() => null);
      if (recRes.ok && recJson?.ok) setReconcile(recJson.data as Reconcile);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const c = new AbortController();
    load(c.signal, days);
    return () => c.abort();
  }, [load, days]);

  const onFile = async (file: File) => {
    setImportMsg(null);
    setPreview(null);
    try {
      const text = await file.text();
      const grid = parseCsv(text);
      if (grid.length < 2) throw new Error('CSV is empty — expected a header row plus data rows.');
      const header = grid[0].map((h) => h.trim().toLowerCase().replace(/[\s_]+/g, ''));
      const idx = (name: string) => header.indexOf(name);
      if (idx('date') === -1 || idx('currency') === -1 || idx('amount') === -1) {
        throw new Error(`Missing required columns. Expected: ${EXPECTED.join(', ')} (date, currency, amount required).`);
      }
      const rows = grid.slice(1, 501).map((cells) => ({
        date: cells[idx('date')],
        campaign: idx('campaign') === -1 ? undefined : cells[idx('campaign')],
        link: idx('link') === -1 ? undefined : cells[idx('link')],
        article: idx('article') === -1 ? undefined : cells[idx('article')],
        externalId: idx('externalid') === -1 ? undefined : cells[idx('externalid')],
        currency: cells[idx('currency')],
        amount: cells[idx('amount')],
        note: idx('note') === -1 ? undefined : cells[idx('note')],
      }));
      const res = await fetch('/api/revenue/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows, preview: true }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Preview failed');
      setPreview(json.data.preview as ImportPreview);
    } catch (err) {
      setImportMsg(err instanceof Error ? err.message : 'Import failed');
    }
  };

  const doImport = async () => {
    if (!fileRef.current?.files?.[0]) return;
    setImporting(true);
    try {
      const text = await fileRef.current.files[0].text();
      const grid = parseCsv(text);
      const header = grid[0].map((h) => h.trim().toLowerCase().replace(/[\s_]+/g, ''));
      const idx = (name: string) => header.indexOf(name);
      const rows = grid.slice(1, 501).map((cells) => ({
        date: cells[idx('date')],
        campaign: idx('campaign') === -1 ? undefined : cells[idx('campaign')],
        link: idx('link') === -1 ? undefined : cells[idx('link')],
        article: idx('article') === -1 ? undefined : cells[idx('article')],
        externalId: idx('externalid') === -1 ? undefined : cells[idx('externalid')],
        currency: cells[idx('currency')],
        amount: cells[idx('amount')],
        note: idx('note') === -1 ? undefined : cells[idx('note')],
      }));
      const res = await fetch('/api/revenue/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows, preview: false }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Import failed');
      const d = json.data as { imported: number; preview: ImportPreview };
      setImportMsg(`${d.imported} imported · ${d.preview.duplicates.length} duplicates skipped · ${d.preview.invalid.length} invalid rejected.`);
      setPreview(null);
      if (fileRef.current) fileRef.current.value = '';
      load(undefined, days);
    } catch (err) {
      setImportMsg(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        kicker="Earn · Return"
        title="Where the traffic pays"
        description="Verified money and labeled estimates — never one blurred number."
        action={
          <div className="flex gap-2">
            <Select value={days} onValueChange={setDays}>
              <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="7">7 days</SelectItem>
                <SelectItem value="30">30 days</SelectItem>
                <SelectItem value="90">90 days</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" onClick={() => load(undefined, days)} disabled={loading}>
              {loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <RefreshCw className="mr-2 size-4" />} Refresh
            </Button>
          </div>
        }
      />
      <IntelligenceLoopBreadCrumb activeStep="monetize" />

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-3">{[0, 1, 2].map((i) => <StatSkeleton key={i} />)}</div>
      ) : error || !data ? (
        <InlineError message={error ?? 'No revenue data yet — import revenue or connect affiliate offers to unlock this view.'} onRetry={() => load(undefined, days)} />
      ) : (
        <>
          <Card className="border-emerald-500/20">
            <CardContent className="space-y-3 p-5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
                <p className="text-sm font-semibold">Verified performance</p>
                <Badge variant="secondary" className="border-emerald-500/20 bg-emerald-500/10 text-[10px] text-emerald-600 dark:text-emerald-400">VERIFIED</Badge>
              </div>
              <div className="grid gap-3 sm:grid-cols-4">
                <div><p className="text-lg font-bold tabular-nums">{data.affiliate.clicks30d.toLocaleString()}</p><p className="text-[11px] text-muted-foreground">Affiliate clicks (30d, real)</p></div>
                <div><p className="text-lg font-bold tabular-nums">{data.affiliate.clicksTotal.toLocaleString()}</p><p className="text-[11px] text-muted-foreground">Total clicks (real)</p></div>
                <div>
                  {data.verified.totals.length === 0
                    ? <><p className="text-lg font-bold text-muted-foreground">—</p><p className="text-[11px] text-muted-foreground">Verified revenue</p></>
                    : data.verified.totals.map((t) => (
                      <div key={t.currency}><p className="text-lg font-bold tabular-nums">{t.total}</p><p className="text-[11px] text-muted-foreground">Verified · {t.transactions} txns</p></div>
                    ))}
                </div>
                <div><p className="text-lg font-bold tabular-nums">{data.verified.transactions30d}</p><p className="text-[11px] text-muted-foreground">Verified transactions (30d)</p></div>
              </div>
              <p className="text-[11px] text-muted-foreground">{data.verified.note}</p>
            </CardContent>
          </Card>

          <Card className="border-amber-500/20">
            <CardContent className="space-y-3 p-5">
              <div className="flex items-center gap-2">
                <Calculator className="size-4 text-amber-600 dark:text-amber-400" />
                <p className="text-sm font-semibold">Estimated performance</p>
                <Badge variant="secondary" className="border-amber-500/20 bg-amber-500/10 text-[10px] text-amber-600 dark:text-amber-400">ESTIMATE</Badge>
                {data.estimatedRevenue.calibrated && (
                  <Badge variant="outline" className="text-[10px]">user-calibrated EPC in play</Badge>
                )}
              </div>
              <p className="text-xl font-bold tabular-nums">{data.estimatedRevenue.range ?? '—'}</p>
              <p className="text-[11px] text-muted-foreground">{data.estimatedRevenue.basis}</p>
            </CardContent>
          </Card>

          {advanced && (
            <Card>
              <CardContent className="space-y-3 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold">Verified revenue trend</p>
                  <Badge variant="secondary" className="border-emerald-500/20 bg-emerald-500/10 text-[10px] text-emerald-600 dark:text-emerald-400">VERIFIED</Badge>
                  <span className="text-[11px] text-muted-foreground">{advanced.trend.range.start} → {advanced.trend.range.end} vs prior {advanced.trend.days}d</span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="ml-auto"
                    disabled={diagnosing || advanced.atRisk.length === 0}
                    onClick={() => { setDiagnosing(true); load(undefined, days, true).finally(() => setDiagnosing(false)); }}
                  >
                    {diagnosing ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : <Sparkles className="mr-1 size-3.5" />}
                    Explain top risk
                  </Button>
                </div>
                {advanced.trend.byCurrency.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No verified revenue in range.</p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-3">
                    {advanced.trend.byCurrency.map((t) => (
                      <div key={t.currency} className="rounded-xl border border-border/60 p-3">
                        <p className="text-[11px] text-muted-foreground">{t.currency} · {t.transactions} txns</p>
                        <p className="text-base font-bold tabular-nums">
                          {(t.cents / 100).toLocaleString('en-US', { style: 'currency', currency: t.currency })}
                        </p>
                        <p className={cn('flex items-center gap-1 text-[11px] tabular-nums', t.changePct === null ? 'text-muted-foreground' : t.changePct >= 0 ? 'text-emerald-400' : 'text-red-400')}>
                          {t.changePct === null ? 'insufficient prior data' : (<>{t.changePct >= 0 ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />} {t.changePct >= 0 ? '+' : ''}{t.changePct.toFixed(1)}%</>)}
                        </p>
                        {advanced.trend.epc.filter((e) => e.currency === t.currency).map((e) => (
                          <p key={e.currency} className="text-[10px] text-muted-foreground">EPC ${e.epc.toFixed(2)} · {advanced.trend.clicks.toLocaleString()} clicks ({advanced.trend.clicksChangePct !== null ? `${advanced.trend.clicksChangePct >= 0 ? '+' : ''}${advanced.trend.clicksChangePct.toFixed(1)}%` : 'n/a'})</p>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
                {advanced.trend.limitedData && <p className="text-[11px] text-amber-400">Limited data in one or both windows — trends are provisional.</p>}
                {diagnosis && (
                  <div className="rounded-xl border border-border/60 p-3 text-xs">
                    <p>{diagnosis.summary}</p>
                    <ul className="mt-1 space-y-0.5 text-muted-foreground">
                      {diagnosis.likelyContributors.map((c, i) => <li key={i}>• {c}</li>)}
                    </ul>
                    {!diagnosis.aiPowered && <p className="mt-1 text-[10px] text-muted-foreground">Deterministic wording (AI unavailable).</p>}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {advanced && advanced.atRisk.length > 0 && (
            <Card className="border-red-500/20">
              <CardContent className="space-y-3 p-5">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="size-4 text-red-400" />
                  <p className="text-sm font-semibold">Revenue at risk</p>
                  <span className="text-[11px] text-muted-foreground">measured declines — exposure, not claimed losses</span>
                </div>
                <div className="space-y-2">
                  {advanced.atRisk.map((r) => (
                    <div key={r.articleId} className="flex flex-col gap-2 rounded-xl border border-border/60 p-3 sm:flex-row sm:items-center">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 text-xs font-medium">
                          <span className="truncate">{r.title}</span>
                          <Badge variant="secondary" className={cn('text-[9px] uppercase', r.severity === 'severe' ? 'border-red-500/30 bg-red-500/10 text-red-400' : r.severity === 'moderate' ? 'border-amber-500/30 bg-amber-500/10 text-amber-400' : 'border-sky-500/30 bg-sky-500/10 text-sky-400')}>
                            {r.severity} · {r.priority}
                          </Badge>
                          {r.atRisk && <span className="tabular-nums text-muted-foreground">{r.atRisk.formatted} at-risk</span>}
                        </p>
                        <ul className="mt-1 space-y-0.5">
                          {r.signals.map((s, i) => <li key={i} className="text-[11px] text-muted-foreground">• {s}</li>)}
                        </ul>
                      </div>
                      <Button size="sm" variant="outline" className="shrink-0" onClick={() => setBriefFor({ articleId: r.articleId, title: r.title })}>
                        Recovery brief
                      </Button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {advanced && (advanced.growers.length > 0 || advanced.decliners.length > 0) && (
            <div className="grid gap-3 lg:grid-cols-2">
              <Card><CardContent className="p-5">
                <p className="mb-3 flex items-center gap-1.5 text-sm font-semibold"><TrendingUp className="size-3.5 text-emerald-400" /> Fastest growing</p>
                {advanced.growers.length === 0 ? <p className="text-xs text-muted-foreground">No strong growers.</p> : (
                  <ul className="space-y-1.5">
                    {advanced.growers.map((g) => (
                      <li key={g.articleId} className="flex items-center justify-between gap-3 text-xs">
                        <span className="min-w-0 flex-1 truncate">{g.title}</span>
                        <span className="shrink-0 tabular-nums text-emerald-400">+{g.changePct.toFixed(0)}%</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent></Card>
              <Card><CardContent className="p-5">
                <p className="mb-3 flex items-center gap-1.5 text-sm font-semibold"><TrendingDown className="size-3.5 text-red-400" /> Biggest declines</p>
                {advanced.decliners.length === 0 ? <p className="text-xs text-muted-foreground">No strong declines.</p> : (
                  <ul className="space-y-1.5">
                    {advanced.decliners.map((g) => (
                      <li key={g.articleId} className="flex items-center justify-between gap-3 text-xs">
                        <span className="min-w-0 flex-1 truncate">{g.title}</span>
                        <span className="shrink-0 tabular-nums text-red-400">{g.changePct.toFixed(0)}%</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent></Card>
            </div>
          )}

          {advanced && advanced.quality.warnings.length > 0 && (
            <Card className="border-border/60">
              <CardContent className="space-y-1 p-5">
                <p className="text-sm font-semibold">Data quality</p>
                {advanced.quality.warnings.map((w, i) => <p key={i} className="text-[11px] text-amber-400">• {w}</p>)}
              </CardContent>
            </Card>
          )}

          {reconcile && (reconcile.clicksWithoutRevenue.length > 0 || reconcile.revenueWithoutClicks.length > 0) && (
            <Card>
              <CardContent className="space-y-3 p-5">
                <div className="flex items-center gap-2">
                  <Scale className="size-4 text-muted-foreground" />
                  <p className="text-sm font-semibold">Reconciliation</p>
                  <span className="text-[11px] text-muted-foreground">clicks vs imported revenue, last {reconcile.days}d</span>
                </div>
                {reconcile.clicksWithoutRevenue.length > 0 && (
                  <div>
                    <p className="mb-1 text-[11px] font-medium text-muted-foreground">Clicks with no imported revenue ({reconcile.clicksWithoutRevenue.length})</p>
                    <ul className="space-y-1">
                      {reconcile.clicksWithoutRevenue.slice(0, 5).map((c) => (
                        <li key={`${c.kind}-${c.id}`} className="text-xs text-muted-foreground">• <span className="text-foreground/80">{c.label.slice(0, 60)}</span> — {c.clicks} clicks</li>
                      ))}
                    </ul>
                  </div>
                )}
                {reconcile.revenueWithoutClicks.length > 0 && (
                  <div>
                    <p className="mb-1 text-[11px] font-medium text-muted-foreground">Revenue with no tracked clicks ({reconcile.revenueWithoutClicks.length})</p>
                    <ul className="space-y-1">
                      {reconcile.revenueWithoutClicks.slice(0, 5).map((r) => (
                        <li key={r.id} className="text-xs text-muted-foreground">• <span className="text-foreground/80">{r.label.slice(0, 60)}</span> — {r.amount.formatted}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {reconcile.notes.map((n, i) => <p key={i} className="text-[10px] text-muted-foreground">{n}</p>)}
              </CardContent>
            </Card>
          )}

          <div className="grid gap-3 lg:grid-cols-2">
            <Card><CardContent className="p-5">
              <p className="mb-3 text-sm font-semibold">Top revenue articles</p>
              {data.revenuePerArticle.length === 0 ? <p className="text-xs text-muted-foreground">No attributed clicks yet — publish with tracked links.</p> : (
                <ul className="space-y-2">
                  {data.revenuePerArticle.map((r) => (
                    <li key={r.articleId ?? r.title} className="flex items-center justify-between gap-3 text-xs">
                      <span className="min-w-0 flex-1 truncate">{r.title}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {r.clicks30d} clicks
                        {r.verifiedRevenue ? <> · <span className="text-emerald-400">{r.verifiedRevenue}</span></> : <> · {r.estimatedRevenue ?? '—'}</>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent></Card>
            <Card><CardContent className="p-5">
              <p className="mb-3 text-sm font-semibold">Top offers</p>
              {data.topProducts.length === 0 ? <p className="text-xs text-muted-foreground">No product clicks yet.</p> : (
                <ul className="space-y-2">
                  {data.topProducts.map((p) => (
                    <li key={p.campaignId ?? p.productName} className="flex items-center justify-between gap-3 text-xs">
                      <span className="min-w-0 flex-1 truncate">
                        {p.productName}
                        {p.calibrated && <Badge variant="outline" className="ml-1 text-[9px]">calibrated</Badge>}
                      </span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {p.clicks30d} clicks
                        {p.verifiedRevenue ? <> · <span className="text-emerald-400">{p.verifiedRevenue}</span></> : <> · {p.estimatedRevenue ?? '—'}</>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent></Card>
          </div>

          <Card><CardContent className="space-y-3 p-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2">
                <Upload className="size-4 text-muted-foreground" />
                <p className="text-sm font-semibold">Import network revenue (CSV)</p>
              </div>
              <div className="flex gap-2 sm:ml-auto">
                <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); }} />
                <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>Choose CSV</Button>
                {preview && (
                  <Button size="sm" disabled={importing || preview.valid.length === 0} onClick={doImport}>
                    {importing ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : null}
                    Import {preview.valid.length} rows
                  </Button>
                )}
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground">Columns: date, campaign, link, article, externalId, currency, amount[, note]. Campaign/link/article accept ids or exact names/URLs/slugs. Preview first — nothing writes until you confirm.</p>
            {importMsg && <p className="text-xs text-muted-foreground">{importMsg}</p>}
            {preview && (
              <div className={cn('rounded-xl border p-3 text-xs', preview.invalid.length > 0 ? 'border-amber-500/20' : 'border-border/60')}>
                <p>{preview.total} rows → <span className="font-semibold text-emerald-400">{preview.valid.length} valid</span> · <span className="font-semibold">{preview.duplicates.length} duplicates</span> · <span className={cn('font-semibold', preview.invalid.length > 0 && 'text-amber-400')}>{preview.invalid.length} invalid</span></p>
                {preview.invalid.slice(0, 8).map((row) => (
                  <p key={row.index} className="mt-1 text-muted-foreground">Row {row.index + 1}: {row.errors.join('; ')}</p>
                ))}
              </div>
            )}
          </CardContent></Card>

          <p className="text-[11px] text-muted-foreground">{data.organic.note} {data.affiliate.ctrNote}</p>
        </>
      )}

      <RecoveryBriefDialog
        articleId={briefFor?.articleId ?? null}
        articleTitle={briefFor?.title}
        opportunityId={null}
        open={briefFor !== null}
        onClose={() => setBriefFor(null)}
      />
    </div>
  );
}
