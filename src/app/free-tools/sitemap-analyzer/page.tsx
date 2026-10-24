'use client';

import React, { useState } from 'react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { ToolResultCTA } from '@/components/free-tools/tool-result-cta';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';
import {
  Map,
  Loader2,
  AlertTriangle,
  RotateCcw,
  Send,
  Check,
  AlertCircle,
  Globe,
  GitBranch,
  Calendar,
  ExternalLink,
} from 'lucide-react';

interface SitemapEntry {
  loc: string;
  lastmod?: string;
  changefreq?: string;
  priority?: string;
}

interface SitemapResult {
  url: string;
  entries: SitemapEntry[];
  total: number;
  byDomain: Array<{ domain: string; count: number }>;
  byPathDepth: Array<{ depth: number; count: number }>;
  withLastmod: number;
  withPriority: number;
  withChangefreq: number;
  httpUrls: number;
  pdfOrMedia: number;
  errors: string[];
  nestedSitemaps: string[];
  score: number;
  grade: string;
  recommendations: string[];
}

export default function SitemapAnalyzerPage() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SitemapResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    setResult(null);
    if (!url.trim()) { setError('Please enter a sitemap URL.'); return; }
    setLoading(true);
    try {
      const res = await fetch('/api/free-tools/sitemap-analyzer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim() }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data?.error || 'Analysis failed.'); return; }
      setResult(data.result);
    } catch (err) {
      setError(getErrorMessage(err, 'Network error. Please try again.'));
    } finally { setLoading(false); }
  }

  function reset() { setUrl(''); setResult(null); setError(null); }

  const score = result?.score ?? 0;
  const gaugeColor = score >= 80 ? '#2E7D4F' : score >= 60 ? '#2F6B4C' : score >= 40 ? '#E0A94A' : '#B03A46';
  const lastmodPct = result && result.total ? Math.round((result.withLastmod / result.total) * 100) : 0;

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <section className="text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-blue-400">Technical SEO</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            Sitemap <span className="text-gradient">Analyzer</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Fetch and inspect any sitemap.xml or sitemap index — URL count, domain distribution, lastmod coverage, depth, and HTTP/media issues — to keep your site fully crawlable
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card/50 p-6 backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="sitemap-url" className="text-sm font-medium text-foreground">Sitemap URL</label>
              <div className="relative mt-2">
                <Map className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="sitemap-url"
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://yourwebsite.com/sitemap.xml"
                  className="w-full rounded-xl border border-border bg-muted/50 py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-primary/50 focus:ring-1 focus:ring-primary/30"
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Accepts sitemap.xml, sitemap indexes, and gzipped variants</p>
            </div>
            <div className="flex items-center justify-between">
              <button type="submit" disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1D4B37] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition hover:shadow-brand/45 disabled:cursor-not-allowed disabled:opacity-60">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {loading ? 'Analyzing…' : 'Analyze Sitemap'}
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
        </section>

        {loading && !result && (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => <div key={i} className="shimmer h-20 rounded-2xl border border-border bg-card/50" />)}
          </div>
        )}

        {result && (
          <div className="space-y-6">
            {/* Score */}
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
                      ['URLs', result.total.toLocaleString()],
                      ['lastmod', `${lastmodPct}%`],
                      ['With priority', `${result.total ? Math.round((result.withPriority / result.total) * 100) : 0}%`],
                      ['HTTP URLs', String(result.httpUrls)],
                    ].map(([k, v]) => (
                      <div key={k} className="rounded-xl border border-border bg-muted/20 p-2.5 text-center">
                        <p className="text-lg font-bold text-foreground">{v}</p>
                        <p className="text-[10px] text-muted-foreground">{k}</p>
                      </div>
                    ))}
                  </div>
                  {result.nestedSitemaps.length > 0 && (
                    <p className="mt-3 text-xs text-muted-foreground">
                      Sitemap index with {result.nestedSitemaps.length} child sitemap(s) — first {Math.min(result.nestedSitemaps.length, 3)} sampled for URLs.
                    </p>
                  )}
                </div>
              </div>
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
              {result.errors.length > 0 && (
                <div className="mt-4 space-y-1 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
                  {result.errors.map((er, i) => (
                    <p key={i} className="flex items-start gap-2 text-xs text-amber-300"><AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{er}</p>
                  ))}
                </div>
              )}
            </section>

            {/* Distribution */}
            <div className="grid gap-4 lg:grid-cols-2">
              {result.byDomain.length > 0 && (
                <section className="rounded-2xl border border-border bg-card/50 p-6">
                  <div className="flex items-center gap-2">
                    <Globe className="h-4 w-4 text-primary" />
                    <h2 className="text-lg font-semibold text-foreground">By Domain</h2>
                  </div>
                  <div className="mt-4 space-y-2">
                    {result.byDomain.map((d) => {
                      const max = result.byDomain[0].count;
                      return (
                        <div key={d.domain}>
                          <div className="flex justify-between text-xs">
                            <span className="truncate text-foreground">{d.domain}</span>
                            <span className="text-muted-foreground">{d.count}</span>
                          </div>
                          <div className="mt-1 h-2 rounded-full bg-muted/30">
                            <div className="h-full rounded-full bg-[#1D4B37]" style={{ width: `${(d.count / max) * 100}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
              {result.byPathDepth.length > 0 && (
                <section className="rounded-2xl border border-border bg-card/50 p-6">
                  <div className="flex items-center gap-2">
                    <GitBranch className="h-4 w-4 text-primary" />
                    <h2 className="text-lg font-semibold text-foreground">URL Depth</h2>
                  </div>
                  <div className="mt-4 space-y-2">
                    {result.byPathDepth.slice(0, 8).map((d) => {
                      const max = Math.max(...result.byPathDepth.map((x) => x.count));
                      return (
                        <div key={d.depth}>
                          <div className="flex justify-between text-xs">
                            <span className="text-foreground">{d.depth} segment{d.depth !== 1 ? 's' : ''} deep</span>
                            <span className="text-muted-foreground">{d.count}</span>
                          </div>
                          <div className="mt-1 h-2 rounded-full bg-muted/30">
                            <div className="h-full rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-500" style={{ width: `${(d.count / max) * 100}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>

            {/* Sample URLs */}
            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-primary" />
                <h2 className="text-lg font-semibold text-foreground">Sample URLs ({Math.min(result.entries.length, 50)})</h2>
              </div>
              <div className="mt-4 max-h-[420px] overflow-y-auto rounded-xl border border-border divide-y divide-border">
                {result.entries.slice(0, 50).map((e, i) => (
                  <div key={i} className="flex items-start gap-3 px-4 py-2.5">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs text-foreground">
                        <a href={e.loc} target="_blank" rel="noopener noreferrer" className="hover:text-teal-700 dark:hover:text-cyan-300">{e.loc}</a>
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {e.lastmod ? `lastmod ${e.lastmod.slice(0, 10)}` : 'no lastmod'}{e.changefreq ? ` · ${e.changefreq}` : ''}{e.priority ? ` · ${e.priority}` : ''}
                      </p>
                    </div>
                    <ExternalLink className="mt-1 h-3 w-3 shrink-0 text-muted-foreground/50" />
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>

      {result && (
        <ToolResultCTA tool="sitemap-analyzer" resultSummary={`Your Sitemap Analyzer result is ready — review the breakdown above, then take the next step.`} />
      )}
    </FreeToolLayout>
  );
}