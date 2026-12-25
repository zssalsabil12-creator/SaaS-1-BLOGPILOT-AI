'use client';

import React, { useState } from 'react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { ToolResultCTA } from '@/components/free-tools/tool-result-cta';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';
import {
  Rocket,
  Loader2,
  AlertTriangle,
  RotateCcw,
  Send,
  Check,
  AlertCircle,
  Timer,
  FileText,
  RefreshCw,
  ExternalLink,
  ArrowRight,
} from 'lucide-react';

interface SpeedResult {
  url: string;
  finalUrl: string;
  ttfbMs: number;
  totalMs: number;
  bytes: number;
  prettifiedBytes: string;
  statusCode: number;
  compression: { detected: boolean; algorithm: string };
  cacheControl: string | null;
  cdnDetected: boolean;
  requests?: { html: number; assets: number } | null;
  redirects: { count: number; chain: Array<{ from: string; to: string; status: number }> };
  score: number;
  grade: string;
  recommendations: string[];
}

function speedLabel(ms: number): string {
  if (ms < 500) return 'Fast';
  if (ms < 1000) return 'Good';
  if (ms < 2500) return 'Moderate';
  return 'Slow';
}

export default function PageSpeedCheckerPage() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SpeedResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    setResult(null);
    if (!url.trim()) { setError('Please enter a URL to check.'); return; }
    setLoading(true);
    try {
      const res = await fetch('/api/free-tools/page-speed-checker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim() }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data?.error || 'Check failed.'); return; }
      setResult(data.result);
    } catch (err) {
      setError(getErrorMessage(err, 'Network error. Please try again.'));
    } finally { setLoading(false); }
  }

  function reset() { setUrl(''); setResult(null); setError(null); }

  const score = result?.score ?? 0;
  const gaugeColor = score >= 80 ? '#2E7D4F' : score >= 60 ? '#2F6B4C' : score >= 40 ? '#E0A94A' : '#B03A46';
  const responseLabel = result ? (result.totalMs < 1000 ? 'text-emerald-400' : result.totalMs < 2500 ? 'text-amber-400' : 'text-rose-400') : '';

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <section className="text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-blue-400">Technical SEO</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            Page Speed <span className="text-gradient">Checker & Performance Test</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Measure real response time, compression, caching, and redirects for any URL. Get a performance grade with concrete fixes
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card/50 p-6 backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="speed-url" className="text-sm font-medium text-foreground">URL to Test</label>
              <div className="relative mt-2">
                <Timer className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="speed-url"
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://yourwebsite.com"
                  className="w-full rounded-xl border border-border bg-muted/50 py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-primary/50 focus:ring-1 focus:ring-primary/30"
                />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <button type="submit" disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#123527] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition hover:shadow-brand/45 disabled:cursor-not-allowed disabled:opacity-60">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
                {loading ? 'Testing…' : 'Run Speed Test'}
              </button>
              {result && (
                <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                  <RotateCcw className="h-3.5 w-3.5" /> New test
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
        </section>

        {loading && !result && (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => <div key={i} className="shimmer h-20 rounded-2xl border border-border bg-card/50" />)}
          </div>
        )}

        {result && (
          <div className="space-y-6">
            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <div className="flex flex-col items-center gap-6 md:flex-row">
                <div className="relative flex h-40 w-40 shrink-0 items-center justify-center">
                  <svg viewBox="0 0 120 120" className="h-40 w-40 -rotate-90">
                    <circle cx="60" cy="60" r="52" fill="none" strokeWidth="10" className="stroke-muted/30" />
                    <circle cx="60" cy="60" r="52" fill="none" strokeWidth="10" strokeLinecap="round" stroke={gaugeColor} strokeDasharray={`${(score / 100) * 326.7} 326.7`} />
                  </svg>
                  <div className="absolute flex flex-col items-center">
                    <span className="text-4xl font-extrabold tabular-nums">{score}</span>
                    <span className="text-xs font-bold uppercase tracking-widest" style={{ color: gaugeColor }}>{result.grade}</span>
                  </div>
                </div>
                <div className="min-w-0 flex-1 text-center md:text-left">
                  <p className="break-all text-xs text-muted-foreground">
                    <a href={result.finalUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-foreground">
                      {result.finalUrl} <ExternalLink className="h-3 w-3" />
                    </a>
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl border border-border bg-muted/20 p-3">
                      <p className={`text-xl font-bold tabular-nums ${responseLabel}`}>{result.totalMs} ms</p>
                      <p className="mt-0.5 text-[10px] text-muted-foreground flex items-center gap-1"><Timer className="h-3 w-3" /> Response · {speedLabel(result.totalMs)}</p>
                    </div>
                    <div className="rounded-xl border border-border bg-muted/20 p-3">
                      <p className="text-xl font-bold tabular-nums text-foreground">{result.ttfbMs} ms</p>
                      <p className="mt-0.5 text-[10px] text-muted-foreground flex items-center gap-1"><RefreshCw className="h-3 w-3" /> Est. TTFB</p>
                    </div>
                    <div className="rounded-xl border border-border bg-muted/20 p-3">
                      <p className="text-xl font-bold tabular-nums text-foreground">{result.prettifiedBytes}</p>
                      <p className="mt-0.5 text-[10px] text-muted-foreground flex items-center gap-1"><FileText className="h-3 w-3" /> HTML size</p>
                    </div>
                    <div className="rounded-xl border border-border bg-muted/20 p-3">
                      <p className="text-xl font-bold tabular-nums text-foreground">{result.requests ? result.requests.assets : '—'}</p>
                      <p className="mt-0.5 text-[10px] text-muted-foreground flex items-center gap-1"><AlertCircle className="h-3 w-3" /> Asset refs</p>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Signal checks */}
            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <h2 className="text-lg font-semibold text-foreground">Signal Checks</h2>
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {[
                  { label: 'Compression', ok: result.compression.detected, detail: result.compression.detected ? `${result.compression.algorithm} enabled` : 'Not compressed' },
                  { label: 'Caching header', ok: !!result.cacheControl && !/max-age=0|no-cache/i.test(result.cacheControl), detail: result.cacheControl || 'None set' },
                  { label: 'CDN / cache hints', ok: result.cdnDetected, detail: result.cdnDetected ? 'Detected' : 'Not detected' },
                  { label: 'HTTP status', ok: result.statusCode < 400, detail: `HTTP ${result.statusCode}` },
                  { label: 'Redirects', ok: result.redirects.count < 2, detail: `${result.redirects.count} redirect chain` },
                ].map((c) => (
                  <div key={c.label} className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${c.ok ? 'border-emerald-500/20 bg-emerald-500/5' : 'border-amber-500/20 bg-amber-500/5'}`}>
                    {c.ok ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground">{c.label}</p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">{c.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Redirect chain */}
            {result.redirects.count > 0 && (
              <section className="rounded-2xl border border-border bg-card/50 p-6">
                <h2 className="text-lg font-semibold text-foreground">Redirect Chain</h2>
                <div className="mt-4 space-y-2">
                  {result.redirects.chain.map((r, i) => (
                    <div key={i} className="flex items-center gap-2 text-sm">
                      <span className="rounded bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">{r.status}</span>
                      <span className="truncate text-muted-foreground">{r.from}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      <span className="truncate text-foreground">{r.to}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Recommendations */}
            <section className="rounded-2xl border border-blue-400/20 bg-blue-400/5 p-6">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-blue-300" />
                <h2 className="text-lg font-semibold text-foreground">Recommendations</h2>
              </div>
              <ul className="mt-4 space-y-2">
                {result.recommendations.map((r, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </div>

      {result && (
        <ToolResultCTA tool="page-speed-checker" resultSummary={`Your Page Speed & Performance result is ready — review the breakdown above, then take the next step.`} />
      )}
    </FreeToolLayout>
  );
}