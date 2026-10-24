'use client';

import React, { useState } from 'react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { ToolResultCTA } from '@/components/free-tools/tool-result-cta';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';
import {
  Anchor,
  Loader2,
  AlertTriangle,
  RotateCcw,
  Search,
  CircleCheck,
  AlertCircle,
  ExternalLink,
  Type,
  Image as ImageIcon,
} from 'lucide-react';

interface AnchorTextItem {
  href: string;
  text: string;
  internal: boolean;
  category: 'descriptive' | 'generic' | 'branded' | 'image' | 'url';
  wordCount: number;
  hasTitle: boolean;
}

interface AnchorTextResult {
  url: string;
  total: number;
  internal: number;
  external: number;
  imageAnchors: number;
  imageWithoutAlt: number;
  byCategory: Record<string, number>;
  topHosts: Array<{ host: string; count: number; internal: boolean }>;
  anchors: AnchorTextItem[];
  score: number;
  grade: string;
  recommendations: string[];
}

const categoryBadge: Record<string, string> = {
  descriptive: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  branded: 'bg-cyan-500/10 text-teal-700 dark:text-cyan-300',
  generic: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
  url: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  image: 'bg-violet-500/10 text-violet-700 dark:text-violet-300',
};

export default function AnchorTextAnalyzerPage() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AnchorTextResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    setResult(null);
    if (!url.trim()) { setError('Please enter a URL to analyze.'); return; }
    setLoading(true);
    try {
      const res = await fetch('/api/free-tools/anchor-text-analyzer', {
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
  const gaugeColor = score >= 75 ? '#2E7D4F' : score >= 50 ? '#2F6B4C' : score >= 30 ? '#E0A94A' : '#B03A46';
  const visible = result ? (showAll ? result.anchors : result.anchors.slice(0, 15)) : [];

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <section className="text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-blue-400">Internal Links</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            Anchor Text <span className="text-gradient">Analyzer</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            See exactly what your links say — descriptive vs generic anchors, image links, and outbound destinations — and fix them for better rankings
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card/50 p-6 backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="ata-url" className="text-sm font-medium text-foreground">Page to Analyze</label>
              <div className="relative mt-2">
                <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="ata-url"
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://yourwebsite.com/blog-post"
                  className="w-full rounded-xl border border-border bg-muted/50 py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-blue-400/50 focus:ring-1 focus:ring-blue-400/30"
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Analyzes up to 60 anchors — internal, external, text, and image links</p>
            </div>
            <div className="flex items-center justify-between">
              <button type="submit" disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#123527] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition hover:shadow-brand/45 disabled:cursor-not-allowed disabled:opacity-60">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Anchor className="h-4 w-4" />}
                {loading ? 'Analyzing…' : 'Analyze Anchor Text'}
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
                      ['Anchors', String(result.total)],
                      ['Descriptive', String((result.byCategory.descriptive || 0) + (result.byCategory.branded || 0))],
                      ['Generic', String(result.byCategory.generic || 0)],
                      ['Image w/o alt', String(result.imageWithoutAlt)],
                    ].map(([k, v]) => (
                      <div key={k} className={`rounded-xl border p-2.5 text-center ${k === 'Generic' && Number(v) > 0 ? 'border-rose-500/30 bg-rose-500/5' : 'border-border bg-muted/20'}`}>
                        <p className={`text-lg font-bold tabular-nums ${k === 'Generic' && Number(v) > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-foreground'}`}>{v}</p>
                        <p className="text-[10px] text-muted-foreground">{k}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {result.topHosts.map((h) => (
                  <div key={h.host} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/20 px-3 py-2">
                    <span className="truncate text-xs text-muted-foreground">
                      {h.internal ? <CircleCheck className="mr-1 inline h-3 w-3 text-emerald-600 dark:text-emerald-400" /> : <ExternalLink className="mr-1 inline h-3 w-3 text-cyan-400" />}
                      {h.host}
                    </span>
                    <span className="text-sm font-bold tabular-nums text-foreground">{h.count}</span>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-foreground">Anchor Report</h2>
                {result.anchors.length > 15 && (
                  <button type="button" onClick={() => setShowAll(!showAll)} className="text-xs text-blue-300 hover:text-blue-200">
                    {showAll ? 'Show fewer' : `Show all ${result.anchors.length}`}
                  </button>
                )}
              </div>
              <div className="mt-4 max-h-[520px] space-y-2 overflow-y-auto rounded-xl border border-border p-2">
                {visible.map((a, i) => (
                  <div key={i} className="flex items-start gap-3 rounded-lg px-3 py-2.5 hover:bg-muted/20">
                    <span className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${categoryBadge[a.category]}`}>{a.category}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-foreground">
                        {a.category === 'image' ? <ImageIcon className="mr-1 inline h-3 w-3 text-violet-400" /> : <Type className="mr-1 inline h-3 w-3 text-emerald-600 dark:text-emerald-400" />}
                        {a.text}
                        <span className="ml-1 text-[10px] text-muted-foreground">· {a.wordCount} word{a.wordCount === 1 ? '' : 's'}</span>
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                        {a.href} · {a.internal ? 'internal' : 'external'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-blue-400/20 bg-blue-400/5 p-6">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-blue-300" />
                <h2 className="text-lg font-semibold text-foreground">Recommendations</h2>
              </div>
              <ul className="mt-4 space-y-2">
                {result.recommendations.map((r, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </div>

      {result && (
        <ToolResultCTA tool="anchor-text-analyzer" resultSummary={`Your Anchor Text Analyzer result is ready — review the breakdown above, then take the next step.`} />
      )}
    </FreeToolLayout>
  );
}