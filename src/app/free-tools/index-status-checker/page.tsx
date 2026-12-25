'use client';

import React, { useState } from 'react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { ToolResultCTA } from '@/components/free-tools/tool-result-cta';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';
import {
  Radar,
  Loader2,
  AlertTriangle,
  RotateCcw,
  Search,
  CircleCheck,
  AlertCircle,
  ExternalLink,
  Check,
} from 'lucide-react';

interface IndexStatusResult {
  url: string;
  domain: string;
  pagesIndexed: number | null;
  countSource: string;
  pageMatched: boolean;
  matchedUrl: string | null;
  topResults: Array<{ position: number; title: string; link: string; snippet?: string }>;
  indexed: boolean | null;
  score: number | null;
  grade: string | null;
  verificationStatus: 'verified' | 'partial' | 'unknown';
  recommendations: string[];
}

export default function IndexStatusCheckerPage() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<IndexStatusResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    setResult(null);
    if (!url.trim()) { setError('Please enter a URL to check.'); return; }
    setLoading(true);
    try {
      const res = await fetch('/api/free-tools/index-status-checker', {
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

  const score = result?.score ?? null;
  const gaugeColor = score === null ? '#858585' : score >= 75 ? '#2E7D4F' : score >= 50 ? '#2F6B4C' : score >= 30 ? '#E0A94A' : '#B03A46';

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <section className="text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-blue-400">Technical SEO</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            Index Status <span className="text-gradient">Checker</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Run a live SERP check to see whether a page or domain appears in Google results. Use Google Search Console for an authoritative page-level indexing decision.
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card/50 p-6 backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="isc-url" className="text-sm font-medium text-foreground">URL or Domain</label>
              <div className="relative mt-2">
                <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="isc-url"
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://yourwebsite.com/blog-post"
                  className="w-full rounded-xl border border-border bg-muted/50 py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-blue-400/50 focus:ring-1 focus:ring-blue-400/30"
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Checks both the exact URL and your domain&apos;s indexed footprint via live search data</p>
            </div>
            <div className="flex items-center justify-between">
              <button type="submit" disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#123527] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition hover:shadow-brand/45 disabled:cursor-not-allowed disabled:opacity-60">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Radar className="h-4 w-4" />}
                {loading ? 'Checking index…' : 'Check Index Status'}
              </button>
              {result && (
                <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                  <RotateCcw className="h-3.5 w-3.5" /> New check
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
                    <circle cx="60" cy="60" r="52" fill="none" strokeWidth="10" strokeLinecap="round" stroke={gaugeColor} strokeDasharray={`${((score ?? 0) / 100) * 326.7} 326.7`} />
                  </svg>
                  <div className="absolute flex flex-col items-center">
                    <span className="text-4xl font-extrabold tabular-nums">{score === null ? '—' : score}</span>
                    <span className="text-xs font-bold uppercase tracking-widest" style={{ color: gaugeColor }}>{result.grade ?? 'Unverified'}</span>
                  </div>
                </div>
                <div className="min-w-0 flex-1 text-center md:text-left">
                  <div className="flex flex-wrap items-center justify-center gap-2 md:justify-start">
                    {result.pageMatched ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                        <CircleCheck className="h-3.5 w-3.5" /> Page found in search results
                      </span>
                    ) : result.indexed === true ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                        <AlertCircle className="h-3.5 w-3.5" /> Domain appears in search results; page not confirmed
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs font-semibold text-muted-foreground">
                        <AlertCircle className="h-3.5 w-3.5" /> Index status could not be verified
                      </span>
                    )}
                  </div>
                  <p className="mt-2 break-all text-xs text-muted-foreground">{result.url}</p>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[
                      ['Indexed pages', result.pagesIndexed !== null ? result.pagesIndexed.toLocaleString() : 'n/a'],
                      ['Domain', result.domain],
                      ['Data source', result.countSource],
                      ['Page match', result.pageMatched ? 'Yes' : 'No'],
                    ].map(([k, v]) => (
                      <div key={k} className="rounded-xl border border-border bg-muted/20 p-2.5 text-center">
                        <p className="text-lg font-bold tabular-nums text-foreground">{v}</p>
                        <p className="text-[10px] text-muted-foreground">{k}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {result.matchedUrl && (
              <a
                href={result.matchedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10"
              >
                <ExternalLink className="h-4 w-4 shrink-0" />
                <span className="truncate">{result.matchedUrl}</span>
              </a>
            )}

            {result.topResults.length > 0 && (
              <section className="rounded-2xl border border-border bg-card/50 p-6">
                <h2 className="text-lg font-semibold text-foreground">Top results for <span className="font-mono text-sm text-cyan-300">site:{result.domain}</span></h2>
                <div className="mt-4 space-y-2">
                  {result.topResults.map((r) => (
                    <a key={r.position} href={r.link} target="_blank" rel="noopener noreferrer" className="block rounded-xl border border-border bg-muted/20 px-4 py-3 transition hover:border-cyan-400/30">
                      <p className="text-sm font-medium text-foreground">
                        <span className="mr-2 text-xs font-bold text-cyan-400">#{r.position}</span>{r.title}
                      </p>
                      {r.snippet && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{r.snippet}</p>}
                    </a>
                  ))}
                </div>
              </section>
            )}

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
        <ToolResultCTA tool="index-status-checker" resultSummary={`Your Index Status Checker result is ready — review the breakdown above, then take the next step.`} />
      )}
    </FreeToolLayout>
  );
}