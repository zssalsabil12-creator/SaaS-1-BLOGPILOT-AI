'use client';

import React, { useState } from 'react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { ToolResultCTA } from '@/components/free-tools/tool-result-cta';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';
import {
  Gauge,
  Loader2,
  AlertTriangle,
  RotateCcw,
  Rocket,
  Check,
  AlertCircle,
  Timer,
  Smartphone,
  Monitor,
} from 'lucide-react';

interface Metric {
  value: number | null;
  label: string | null;
}

interface FieldExperience {
  overallCategory: string | null;
  metrics: Record<string, { percentile: number | null; category: string | null }>;
}

interface PsyResult {
  configured: boolean;
  cacheStatus?: 'live' | 'cached' | 'stale';
  cacheNotice?: string;
  url: string;
  strategy: 'mobile' | 'desktop';
  fetchedAt: string;
  scores: {
    performance: number | null;
    accessibility: number | null;
    bestPractices: number | null;
    seo: number | null;
  };
  lab: {
    lcp: Metric;
    inp: Metric;
    cls: Metric;
    tbt: Metric;
    fcp: Metric;
    speedIndex: Metric;
    ttfb: Metric;
  };
  field: FieldExperience;
  originField: FieldExperience;
  failingAudits: string[];
}

function scoreColor(score: number | null): string {
  if (score === null) return 'text-muted-foreground';
  if (score >= 90) return '#2E7D4F';
  if (score >= 50) return '#E0A94A';
  return '#B03A46';
}

function barColor(score: number | null): string {
  if (score === null) return 'bg-muted/40';
  if (score >= 90) return 'from-emerald-400 to-emerald-500';
  if (score >= 50) return 'from-amber-400 to-amber-500';
  return 'from-rose-400 to-rose-500';
}

function metricCell(label: string, m: Metric): { label: string; value: string } {
  return { label, value: m.label ?? (m.value === null ? '—' : `${m.value}ms`) };
}

export default function PageSpeedInsightsPage() {
  const [url, setUrl] = useState('');
  const [strategy, setStrategy] = useState<'mobile' | 'desktop'>('mobile');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PsyResult | null>(null);
  const [notConfigured, setNotConfigured] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    setResult(null);
    setNotConfigured(false);
    if (!url.trim()) { setError('Please enter a URL to analyze.'); return; }
    setLoading(true);
    try {
      const res = await fetch('/api/free-tools/pagespeed-insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim(), strategy }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data?.error || 'Analysis failed.'); return; }
      if (data.configured === false && !data.result) { setNotConfigured(true); return; }
      setResult(data.result);
    } catch (err) {
      setError(getErrorMessage(err, 'Network error. Please try again.'));
    } finally { setLoading(false); }
  }

  function reset() { setUrl(''); setResult(null); setError(null); setNotConfigured(false); }

  const categoryRows = [
    { key: 'performance', label: 'Performance' },
    { key: 'accessibility', label: 'Accessibility' },
    { key: 'bestPractices', label: 'Best Practices' },
    { key: 'seo', label: 'SEO' },
  ] as const;

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <section className="text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-blue-400">Technical SEO</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            Google PageSpeed <span className="text-gradient">Insights &amp; Core Web Vitals</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Real Lighthouse + CrUX data from Google&apos;s PageSpeed Insights API: Core Web Vitals and a complete scorecard for any public URL
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card/50 p-6 backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="psi-url" className="text-sm font-medium text-foreground">URL to Analyze</label>
              <div className="relative mt-2">
                <Gauge className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="psi-url"
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://yourwebsite.com/page"
                  className="w-full rounded-xl border border-border bg-muted/50 py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-primary/50 focus:ring-1 focus:ring-primary/30"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setStrategy('mobile')}
                className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                  strategy === 'mobile'
                    ? 'border-cyan-400/50 bg-cyan-400/10 text-cyan-200'
                    : 'border-border bg-muted/20 text-muted-foreground hover:bg-muted/30'
                }`}
              >
                <Smartphone className="h-4 w-4" /> Mobile (throttled)
              </button>
              <button
                type="button"
                onClick={() => setStrategy('desktop')}
                className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                  strategy === 'desktop'
                    ? 'border-violet-400/50 bg-violet-400/10 text-violet-200'
                    : 'border-border bg-muted/20 text-muted-foreground hover:bg-muted/30'
                }`}
              >
                <Monitor className="h-4 w-4" /> Desktop
              </button>
            </div>

            <div className="flex items-center justify-between">
              <button type="submit" disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#123527] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition hover:shadow-brand/45 disabled:cursor-not-allowed disabled:opacity-60">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
                {loading ? 'Running Google Lighthouse…' : 'Run Analysis'}
              </button>
              {result && (
                <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                  <RotateCcw className="h-3.5 w-3.5" /> New analysis
                </button>
              )}
            </div>
          </form>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-500/20 bg-rose-500/5 px-4 py-3 text-sm text-rose-600 dark:text-rose-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {notConfigured && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Google did not return PageSpeed results for this keyless request. Add <code className="rounded bg-black/30 px-1">PAGESPEED_API_KEY</code> to the server environment and retry. BlogPilot does not fabricate scores
              </span>
            </div>
          )}

          {result?.cacheStatus === 'stale' && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{result.cacheNotice || 'Google could not complete a new test. The result below is the last successful measurement, not a new run.'}</span>
            </div>
          )}
          {result?.cacheStatus === 'cached' && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-blue-500/20 bg-blue-500/5 px-4 py-3 text-sm text-blue-700 dark:text-blue-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Showing a recent cached Google result from the timestamp below. This avoids unnecessary repeat requests to PageSpeed Insights.</span>
            </div>
          )}
          {result && !result.configured && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-blue-500/20 bg-blue-500/5 px-4 py-3 text-sm text-blue-700 dark:text-blue-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>These are live Google Lighthouse results requested without an API key. Google permits limited keyless requests; configure PAGESPEED_API_KEY on the server for more reliable automated usage.</span>
            </div>
          )}
        </section>

        {loading && !result && (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => <div key={i} className="shimmer h-20 rounded-2xl border border-border bg-card/50" />)}
          </div>
        )}

        {result && (
          <div className="space-y-6">
            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="break-all text-xs text-muted-foreground">{result.url}</p>
                <p className="text-xs text-muted-foreground capitalize">{result.strategy} · {new Date(result.fetchedAt).toLocaleString()}</p>
              </div>
              <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
                {categoryRows.map((c) => {
                  const score = result.scores[c.key];
                  return (
                    <div key={c.key} className="rounded-xl border border-border bg-muted/20 p-4">
                      <div className="flex items-baseline justify-between">
                        <span className="text-2xl font-extrabold tabular-nums" style={{ color: scoreColor(score) }}>
                          {score === null ? '—' : score}
                        </span>
                        {score !== null && <span className="text-[10px] text-muted-foreground">/100</span>}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{c.label}</p>
                      <div className="mt-2 h-1.5 rounded-full bg-muted/30">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r ${barColor(score)} transition-all`}
                          style={{ width: `${score === null ? 0 : score}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
                <Timer className="h-5 w-5 text-cyan-300" /> Lab Core Web Vitals (Lighthouse)
              </h2>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[metricCell('LCP', result.lab.lcp), metricCell('INP', result.lab.inp), metricCell('CLS', result.lab.cls), metricCell('TBT', result.lab.tbt), metricCell('FCP', result.lab.fcp), metricCell('Speed Index', result.lab.speedIndex), metricCell('TTFB', result.lab.ttfb)].map((m, i) => (
                  <div key={i} className="rounded-xl border border-border bg-muted/20 p-3">
                    <p className="text-lg font-bold tabular-nums text-foreground">{m.value}</p>
                    <p className="mt-0.5 text-[10px] text-muted-foreground">{m.label}</p>
                  </div>
                ))}
              </div>
            </section>

            {(result.field.overallCategory || result.originField.overallCategory) && (
              <section className="rounded-2xl border border-blue-400/20 bg-blue-400/5 p-6">
                <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
                  <Check className="h-5 w-5 text-blue-300" /> Real-User Field Data (CrUX)
                </h2>
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">This URL · {result.field.overallCategory ?? 'no data'}</p>
                    <div className="mt-2 space-y-1">
                      {Object.entries(result.field.metrics).map(([k, v]) => (
                        <div key={k} className="flex justify-between text-sm">
                          <span className="text-muted-foreground">{k}</span>
                          <span className="text-foreground">{v.percentile !== null ? v.percentile : '—'} ({v.category ?? '—'})</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Origin · {result.originField.overallCategory ?? 'no data'}</p>
                    <div className="mt-2 space-y-1">
                      {Object.entries(result.originField.metrics).map(([k, v]) => (
                        <div key={k} className="flex justify-between text-sm">
                          <span className="text-muted-foreground">{k}</span>
                          <span className="text-foreground">{v.percentile !== null ? v.percentile : '—'} ({v.category ?? '—'})</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  When a page or origin has too little traffic, Google returns no field data — only lab metrics above are shown in that case
                </p>
              </section>
            )}

            {result.failingAudits.length > 0 && (
              <section className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-6">
                <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
                  <AlertTriangle className="h-5 w-5 text-amber-300" /> Failing Audits ({result.failingAudits.length})
                </h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  {result.failingAudits.map((a) => (
                    <span key={a} className="rounded-lg border border-amber-500/20 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-200">{a}</span>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      {result && (
        <ToolResultCTA tool="pagespeed-insights" resultSummary={`Your PageSpeed Insights (Google) result is ready — review the breakdown above, then take the next step.`} />
      )}
    </FreeToolLayout>
  );
}
