'use client';

import React, { useState } from 'react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { ToolResultCTA } from '@/components/free-tools/tool-result-cta';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';
import {
  Image as ImageIcon,
  Loader2,
  AlertTriangle,
  RotateCcw,
  Send,
  Check,
  X,
  AlertCircle,
  Search,
} from 'lucide-react';

interface ImageRow {
  src: string;
  alt: string;
  hasAlt: boolean;
  filename: string;
  descriptiveFilename: boolean;
  width: number;
  height: number;
  hasDimensions: boolean;
  hasLazyLoading: boolean;
  isLargestContentful: boolean;
  checkmarks: string[];
}

interface ImageSeoResult {
  url: string;
  totalImages: number;
  missingAlt: number;
  totalWithAlt: number;
  altCoverage: number;
  descriptiveFilenames: number;
  missingDimensions: number;
  noLazyLoading: number;
  duplicates: number;
  score: number;
  grade: string;
  largestImages: Array<{ src: string; width: number; height: number }>;
  images: ImageRow[];
  recommendations: string[];
  cdnDetected: boolean;
}

export default function ImageSeoAnalyzerPage() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ImageSeoResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showBad, setShowBad] = useState(false);

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    setResult(null);
    if (!url.trim()) { setError('Please enter a URL to analyze.'); return; }
    setLoading(true);
    try {
      const res = await fetch('/api/free-tools/image-seo-analyzer', {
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

  function reset() { setUrl(''); setResult(null); setError(null); setShowBad(false); }

  const score = result?.score ?? 0;
  const gaugeColor = score >= 80 ? '#2E7D4F' : score >= 60 ? '#2F6B4C' : score >= 40 ? '#E0A94A' : '#B03A46';
  const imagesToShow = result?.images.filter((i) => (showBad ? !i.hasAlt || !i.hasDimensions || !i.descriptiveFilename : true)) ?? [];

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <section className="text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-blue-400">Technical SEO</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            Image SEO <span className="text-gradient">Analyzer</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Audit every image on a page — alt text, descriptive filenames, dimensions, lazy loading, and duplication — and get a score with actionable fixes
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card/50 p-6 backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="img-url" className="text-sm font-medium text-foreground">Page URL</label>
              <div className="relative mt-2">
                <ImageIcon className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="img-url"
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://yourwebsite.com/page"
                  className="w-full rounded-xl border border-border bg-muted/50 py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-primary/50 focus:ring-1 focus:ring-primary/30"
                />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <button type="submit" disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#123527] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition hover:shadow-brand/45 disabled:cursor-not-allowed disabled:opacity-60">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {loading ? 'Analyzing…' : 'Analyze Images'}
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
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {[
                      ['Images', String(result.totalImages)],
                      ['Missing alt', String(result.missingAlt)],
                      ['Alt coverage', `${result.altCoverage}%`],
                      ['Generic filenames', String(result.totalImages - result.descriptiveFilenames)],
                      ['No dimensions', String(result.missingDimensions)],
                      ['Not lazy-loaded', String(result.noLazyLoading)],
                    ].map(([k, v]) => (
                      <div key={k} className="rounded-xl border border-border bg-muted/20 p-2.5 text-center">
                        <p className="text-lg font-bold text-foreground">{v}</p>
                        <p className="text-[10px] text-muted-foreground">{k}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* Recommendations */}
            <section className="rounded-2xl border border-blue-400/20 bg-blue-400/5 p-6">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-blue-300" />
                <h2 className="text-lg font-semibold text-foreground">Recommended Fixes</h2>
              </div>
              <ul className="mt-4 space-y-2">
                {result.recommendations.map((r, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted-foreground/70">
                {result.cdnDetected ? 'CDN delivery detected — great for Core Web Vitals.' : 'No CDN detected for images.'}
              </p>
            </section>

            {/* Largest images */}
            {result.largestImages.length > 0 && (
              <section className="rounded-2xl border border-border bg-card/50 p-6">
                <div className="flex items-center gap-2">
                  <Search className="h-5 w-5 text-primary" />
                  <h2 className="text-lg font-semibold text-foreground">Largest Images (likely LCP candidates)</h2>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {result.largestImages.map((img, i) => (
                    <div key={i} className="rounded-xl border border-border bg-muted/20 p-3">
                      <img src={img.src} alt="" className="h-28 w-full rounded-lg object-cover" loading="lazy" />
                      <p className="mt-2 truncate text-xs text-foreground">{img.width}×{img.height}</p>
                      <p className="truncate text-[11px] text-muted-foreground">{img.src}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Image table */}
            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-foreground">All Images ({result.images.length})</h2>
                <button onClick={() => setShowBad((v) => !v)} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${showBad ? 'border-amber-400/40 bg-amber-400/10 text-amber-300' : 'border-border text-muted-foreground hover:text-foreground'}`}>
                  <AlertCircle className="h-3.5 w-3.5" /> Issues only
                </button>
              </div>
              <div className="mt-4 overflow-x-auto rounded-xl border border-border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/30">
                      <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">Image</th>
                      <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">Alt text</th>
                      <th className="px-4 py-2.5 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">Filename</th>
                      <th className="px-4 py-2.5 text-center text-xs font-medium uppercase tracking-wider text-muted-foreground">Dim</th>
                      <th className="px-4 py-2.5 text-center text-xs font-medium uppercase tracking-wider text-muted-foreground">Lazy</th>
                      <th className="px-4 py-2.5 text-center text-xs font-medium uppercase tracking-wider text-muted-foreground">Alt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {imagesToShow.length === 0 && (
                      <tr><td colSpan={6} className="px-4 py-6 text-center text-sm text-muted-foreground">No images match this filter</td></tr>
                    )}
                    {imagesToShow.map((img, i) => (
                      <tr key={i} className="transition hover:bg-muted/20">
                        <td className="px-4 py-2.5">
                          {img.src ? <img src={img.src} alt="" className="h-10 w-16 rounded-lg object-cover" loading="lazy" /> : <span className="text-xs text-muted-foreground">—</span>}
                        </td>
                        <td className="max-w-[220px] px-4 py-2.5">
                          <span className={img.hasAlt ? 'text-foreground' : 'text-rose-400'}>{img.hasAlt ? img.alt : 'Missing'}</span>
                        </td>
                        <td className="max-w-[180px] px-4 py-2.5">
                          <span className={img.descriptiveFilename ? 'text-foreground' : 'text-amber-400'}>{img.filename || '—'}</span>
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          {img.hasDimensions ? <Check className="mx-auto h-4 w-4 text-emerald-400" /> : <X className="mx-auto h-4 w-4 text-rose-400" />}
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          {img.hasLazyLoading ? <Check className="mx-auto h-4 w-4 text-emerald-400" /> : <X className="mx-auto h-4 w-4 text-amber-400" />}
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          {img.hasAlt ? <Check className="mx-auto h-4 w-4 text-emerald-400" /> : <X className="mx-auto h-4 w-4 text-rose-400" />}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </div>

      {result && (
        <ToolResultCTA tool="image-seo-analyzer" resultSummary={`Your Image SEO Analyzer result is ready — review the breakdown above, then take the next step.`} />
      )}
    </FreeToolLayout>
  );
}