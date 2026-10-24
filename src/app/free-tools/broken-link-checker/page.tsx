'use client';

import React, { useState } from 'react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { ToolResultCTA } from '@/components/free-tools/tool-result-cta';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';
import {
  Unlink,
  Loader2,
  AlertTriangle,
  RotateCcw,
  Send,
  Check,
  AlertCircle,
  Link2,
  ExternalLink,
  CircleCheck,
} from 'lucide-react';

interface LinkCheck {
  href: string;
  text: string;
  internal: boolean;
  status: number;
  ok: boolean;
}

interface BrokenLinkResult {
  url: string;
  total: number;
  checked: number;
  broken: number;
  internal: number;
  external: number;
  links: LinkCheck[];
  skipped: string[];
  score: number;
  grade: string;
  recommendations: string[];
}

export default function BrokenLinkCheckerPage() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<BrokenLinkResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    setResult(null);
    if (!url.trim()) { setError('Please enter a URL to scan.'); return; }
    setLoading(true);
    try {
      const res = await fetch('/api/free-tools/broken-link-checker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim() }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data?.error || 'Scan failed.'); return; }
      setResult(data.result);
    } catch (err) {
      setError(getErrorMessage(err, 'Network error. Please try again.'));
    } finally { setLoading(false); }
  }

  function reset() { setUrl(''); setResult(null); setError(null); }

  const score = result?.score ?? 0;
  const gaugeColor = score >= 75 ? '#2E7D4F' : score >= 50 ? '#2F6B4C' : score >= 30 ? '#E0A94A' : '#B03A46';
  const visible = result ? (showAll ? result.links : result.links.slice(0, 12)) : [];

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <section className="text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-blue-400">Technical SEO</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            Broken Link <span className="text-gradient">Checker</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Scan any page for broken internal and external links — status code, anchor text, and a prioritized fix list
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card/50 p-6 backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="blc-url" className="text-sm font-medium text-foreground">Page to Scan</label>
              <div className="relative mt-2">
                <Unlink className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="blc-url"
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://yourwebsite.com/blog-post"
                  className="w-full rounded-xl border border-border bg-muted/50 py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-blue-400/50 focus:ring-1 focus:ring-blue-400/30"
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Scans up to 40 http(s) links on the page (mailto/tel/js are skipped)</p>
            </div>
            <div className="flex items-center justify-between">
              <button type="submit" disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#123527] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition hover:shadow-brand/45 disabled:cursor-not-allowed disabled:opacity-60">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
                {loading ? 'Checking links…' : 'Scan for Broken Links'}
              </button>
              {result && (
                <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                  <RotateCcw className="h-3.5 w-3.5" /> New scan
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
                  <p className="break-all text-xs text-muted-foreground">{result.url}</p>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[
                      ['Links checked', String(result.checked)],
                      ['Broken', String(result.broken)],
                      ['Internal', String(result.internal)],
                      ['External', String(result.external)],
                    ].map(([k, v]) => (
                      <div key={k} className={`rounded-xl border p-2.5 text-center ${k === 'Broken' && result.broken > 0 ? 'border-rose-500/30 bg-rose-500/5' : 'border-border bg-muted/20'}`}>
                        <p className={`text-lg font-bold tabular-nums ${k === 'Broken' && result.broken > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-foreground'}`}>{v}</p>
                        <p className="text-[10px] text-muted-foreground">{k}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* Link list */}
            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-foreground">Link Report</h2>
                {result.links.length > 12 && (
                  <button type="button" onClick={() => setShowAll(!showAll)} className="text-xs text-blue-300 hover:text-blue-200">
                    {showAll ? 'Show fewer' : `Show all ${result.links.length}`}
                  </button>
                )}
              </div>
              <div className="mt-4 max-h-[520px] space-y-2 overflow-y-auto rounded-xl border border-border p-2">
                {visible.map((link, i) => (
                  <div key={i} className="flex items-start gap-3 rounded-lg px-3 py-2.5 hover:bg-muted/20">
                    {link.ok ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs text-foreground">
                        <a href={link.href} target="_blank" rel="noopener noreferrer" className="hover:text-teal-700 dark:hover:text-cyan-300">{link.href}</a>
                      </p>
                      <p className="mt-0.5 text-[10px] text-muted-foreground">
                        {link.text} · {link.internal ? 'internal' : 'external'} ·{' '}
                        <span className={link.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>{link.status === 0 ? 'no response' : `HTTP ${link.status}`}</span>
                      </p>
                    </div>
                    {!link.internal && <ExternalLink className="mt-1 h-3 w-3 shrink-0 text-muted-foreground/50" />}
                  </div>
                ))}
              </div>
              {result.skipped.length > 0 && (
                <p className="mt-3 text-[10px] text-muted-foreground">Skipped {result.skipped.length} non-http(s) link{result.skipped.length !== 1 ? 's' : ''}: {result.skipped.slice(0, 4).join(', ')}{result.skipped.length > 4 ? '…' : ''}</p>
              )}
            </section>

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
        <ToolResultCTA tool="broken-link-checker" resultSummary={`Your Broken Link Checker result is ready — review the breakdown above, then take the next step.`} />
      )}
    </FreeToolLayout>
  );
}