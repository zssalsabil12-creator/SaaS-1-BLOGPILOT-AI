'use client';

import React, { useState, useEffect } from 'react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { ToolResultCTA } from '@/components/free-tools/tool-result-cta';
import { trackToolEvent } from '@/lib/free-tools/tracking';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';
import {
  SearchCheck,
  Loader2,
  AlertTriangle,
  RotateCcw,
  Send,
  Check,
  AlertCircle,
  Trophy,
  XCircle,
  Ghost,
  TrendingUp,
  Plus,
  X } from 'lucide-react';

interface GapCompetitor {
  domain: string;
  rank: number | null;
  found: boolean;
}

interface KeywordGapRow {
  keyword: string;
  me: { rank: number | null; found: boolean };
  competitors: GapCompetitor[];
  classification: 'opportunity' | 'shared' | 'clear';
  note: string;
}

interface GapResult {
  domain?: string;
  competitorDomains: string[];
  rows: KeywordGapRow[];
  gaps: number;
  shared: number;
  byCompetitor: Array<{ domain: string; wins: number; bestRank: number | null; exampleKeyword: string }>;
  score: number;
  recommendations: string[];
}

const EXAMPLES = [
  'seo tools for bloggers',
  'best ai content writer',
  'keyword research for free',
  'how to rank on google',
];

export default function KeywordGapAnalyzerPage() {
  const [domain, setDomain] = useState('');
  const [competitors, setCompetitors] = useState<string[]>(['']);
  const [keywords, setKeywords] = useState<string[]>(['']);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<GapResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  function updateArr(arr: string[], i: number, v: string): string[] { const a = [...arr]; a[i] = v; return a; }

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    setResult(null);
    const comps = competitors.map((c) => c.trim()).filter(Boolean);
    const kws = keywords.map((k) => k.trim()).filter(Boolean);
    if (comps.length === 0) { setError('Add at least one competitor domain.'); return; }
    if (kws.length === 0) { setError('Add at least one keyword.'); return; }
    trackToolEvent('keyword-gap-analyzer', 'tool_run');
    setLoading(true);
    try {
      const res = await fetch('/api/free-tools/keyword-gap-analyzer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain: domain.trim() || undefined,
          competitors: comps,
          keywords: kws }) });
      const data = await res.json();
      if (!res.ok) { setError(data?.error || 'Analysis failed.'); return; }
      setResult(data.result);
      trackToolEvent('keyword-gap-analyzer', 'result_generated');
    } catch (err) {
      setError(getErrorMessage(err, 'Network error. Please try again.'));
    } finally { setLoading(false); }
  }

  function reset() { setResult(null); setError(null); }

  useEffect(() => {
    trackToolEvent('keyword-gap-analyzer', 'tool_view');
  }, []);

  const score = result?.score ?? 0;
  const gaugeColor = score >= 60 ? '#2E7D4F' : score >= 30 ? '#2F6B4C' : '#B03A46';

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <section className="text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-blue-400">SEO Research</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            Keyword Gap <span className="text-gradient">Analysis Tool</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Compare live Google top-10 results for your keywords. Find competitor ranking gaps and relevant queries your site may be missing
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card/50 p-6 backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="gap-domain" className="text-sm font-medium text-foreground">Your domain <span className="text-muted-foreground">(optional)</span></label>
              <input
                id="gap-domain"
                type="url"
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                placeholder="https://yoursite.com"
                className="mt-2 w-full rounded-xl border border-border bg-muted/50 py-3 pl-4 pr-4 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-blue-400/50 focus:ring-1 focus:ring-blue-400/30"
              />
              <p className="mt-1 text-xs text-muted-foreground">Leave empty to only see where competitors rank</p>
            </div>

            <div>
              <label className="text-sm font-medium text-foreground">Competitor domains <span className="text-muted-foreground">(up to 3)</span></label>
              <div className="mt-2 space-y-2">
                {competitors.map((c, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      type="url"
                      value={c}
                      onChange={(e) => setCompetitors(updateArr(competitors, i, e.target.value))}
                      placeholder="https://competitor.com"
                      className="w-full rounded-xl border border-border bg-muted/50 py-3 pl-4 pr-4 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-blue-400/50 focus:ring-1 focus:ring-blue-400/30"
                    />
                    <button type="button" disabled={competitors.length <= 1} onClick={() => setCompetitors(competitors.filter((_, idx) => idx !== i))} className="rounded-lg border border-border bg-muted/30 p-2.5 text-muted-foreground transition hover:text-rose-600 dark:hover:text-rose-400 disabled:cursor-not-allowed disabled:opacity-40">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
              {competitors.length < 3 && (
                <button type="button" onClick={() => setCompetitors([...competitors, ''])} className="mt-2 inline-flex items-center gap-1.5 text-xs text-blue-300 hover:text-blue-200">
                  <Plus className="h-3.5 w-3.5" /> Add competitor
                </button>
              )}
            </div>

            <div>
              <label className="text-sm font-medium text-foreground">Keywords <span className="text-muted-foreground">(up to 6)</span></label>
              <div className="mt-2 space-y-2">
                {keywords.map((k, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={k}
                      onChange={(e) => setKeywords(updateArr(keywords, i, e.target.value))}
                      placeholder={EXAMPLES[i % EXAMPLES.length]}
                      className="w-full rounded-xl border border-border bg-muted/50 py-3 pl-4 pr-4 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-blue-400/50 focus:ring-1 focus:ring-blue-400/30"
                    />
                    <button type="button" disabled={keywords.length <= 1} onClick={() => setKeywords(keywords.filter((_, idx) => idx !== i))} className="rounded-lg border border-border bg-muted/30 p-2.5 text-muted-foreground transition hover:text-rose-600 dark:hover:text-rose-400 disabled:cursor-not-allowed disabled:opacity-40">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
              {keywords.length < 6 && (
                <button type="button" onClick={() => setKeywords([...keywords, ''])} className="mt-2 inline-flex items-center gap-1.5 text-xs text-blue-300 hover:text-blue-200">
                  <Plus className="h-3.5 w-3.5" /> Add keyword
                </button>
              )}
            </div>

            <div className="flex items-center justify-between">
              <button type="submit" disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#123527] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition hover:shadow-brand/45 disabled:cursor-not-allowed disabled:opacity-60">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <SearchCheck className="h-4 w-4" />}
                {loading ? 'Checking live SERPs…' : 'Find Gaps'}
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
            {[1, 2, 3].map((i) => <div key={i} className="shimmer h-16 rounded-2xl border border-border bg-card/50" />)}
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
                    <span className="text-xs font-bold uppercase tracking-widest" style={{ color: gaugeColor }}>{result.gaps} gaps</span>
                  </div>
                </div>
                <div className="min-w-0 flex-1 text-center md:text-left">
                  <p className="text-sm text-muted-foreground">
                    {result.domain ? `Tracking ${result.domain} vs ` : 'Tracking '}
                    {result.competitorDomains.join(', ')} across {result.rows.length} keyword{result.rows.length !== 1 ? 's' : ''}.
                  </p>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-center">
                      <p className="text-xl font-bold text-amber-700 dark:text-amber-300"><Trophy className="mr-1 inline h-4 w-4 align-text-bottom" />{result.gaps}</p>
                      <p className="text-[10px] text-muted-foreground">Gap opportunities</p>
                    </div>
                    <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-3 text-center">
                      <p className="text-xl font-bold text-sky-700 dark:text-sky-300">{result.shared}</p>
                      <p className="text-[10px] text-muted-foreground">Shared rankings</p>
                    </div>
                    <div className="rounded-xl border border-border bg-muted/20 p-3 text-center">
                      <p className="text-xl font-bold text-foreground">{result.rows.length}</p>
                      <p className="text-[10px] text-muted-foreground">Keywords checked</p>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Per-keyword table */}
            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <h2 className="text-lg font-semibold text-foreground">Keyword breakdown</h2>
              <div className="mt-4 space-y-3">
                {result.rows.map((row, i) => (
                  <div key={i} className={`rounded-xl border px-4 py-3 ${
                    row.classification === 'opportunity' ? 'border-amber-500/30 bg-amber-500/5'
                      : row.classification === 'shared' ? 'border-sky-500/20 bg-sky-500/5'
                      : 'border-border bg-muted/10'
                  }`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-foreground">{row.keyword}</span>
                      {row.classification === 'opportunity' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300"><Trophy className="h-3 w-3" /> Opportunity</span>
                      ) : row.classification === 'shared' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2.5 py-0.5 text-xs font-semibold text-sky-700 dark:text-sky-300"><TrendingUp className="h-3 w-3" /> Shared</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-muted/40 px-2.5 py-0.5 text-xs text-muted-foreground"><Ghost className="h-3 w-3" /> Clear</span>
                      )}
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {row.me.found && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-xs text-emerald-700 dark:text-emerald-300">
                          <Check className="h-3 w-3" /> You · #{row.me.rank}
                        </span>
                      )}
                      {!row.me.found && result.domain && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-rose-500/20 bg-rose-500/10 px-2.5 py-1 text-xs text-rose-700 dark:text-rose-300">
                          <XCircle className="h-3 w-3" /> You · not in top 10
                        </span>
                      )}
                      {row.competitors.map((c) => c.found ? (
                        <span key={c.domain} className="inline-flex items-center gap-1 rounded-lg border border-border bg-muted/30 px-2.5 py-1 text-xs text-foreground">
                          {c.domain} · #{c.rank}
                        </span>
                      ) : null)}
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">{row.note}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* By competitor summary */}
            {result.byCompetitor.some((c) => c.wins > 0) && (
              <section className="rounded-2xl border border-border bg-card/50 p-6">
                <h2 className="text-lg font-semibold text-foreground">Where you lose ground</h2>
                <div className="mt-4 space-y-2">
                  {result.byCompetitor.map((c) => {
                    const max = Math.max(...result.byCompetitor.map((x) => x.wins), 1);
                    return (
                      <div key={c.domain}>
                        <div className="flex justify-between text-sm">
                          <span className="truncate text-foreground">{c.domain}</span>
                          <span className="text-muted-foreground">{c.wins} win{c.wins !== 1 ? 's' : ''}{c.bestRank ? ` · best #${c.bestRank}` : ''}</span>
                        </div>
                        <div className="mt-1.5 h-2 rounded-full bg-muted/30">
                          <div className="h-full rounded-full bg-brand" style={{ width: `${(c.wins / max) * 100}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Recommendations */}
            <section className="rounded-2xl border border-blue-400/20 bg-blue-400/5 p-6">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-blue-300" />
                <h2 className="text-lg font-semibold text-foreground">Next moves</h2>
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
            <ToolResultCTA
              tool="keyword-gap-analyzer"
              resultSummary={`Gap score ${score}/100 across ${result.byCompetitor.length} competitors — ${result.recommendations.length} recommended moves.`}
            />
          </div>
        )}
      </div>
    </FreeToolLayout>
  );
}