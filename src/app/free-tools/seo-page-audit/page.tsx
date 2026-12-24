'use client';

import React, { useState, useEffect } from 'react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { ToolResultCTA, ToolFaq } from '@/components/free-tools/tool-result-cta';
import { trackToolEvent } from '@/lib/free-tools/tracking';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';
import {
  Gauge,
  Loader2,
  AlertTriangle,
  RotateCcw,
  Check,
  X,
  AlertCircle,
  Info,
  ArrowUpRight,
  Send,
  FileText,
  Image as ImageIcon,
  Link2,
  Braces,
  ListTree,
  Tag } from 'lucide-react';

interface AuditCheck {
  label: string;
  status: 'pass' | 'warn' | 'fail' | 'info';
  detail: string;
  weight: number;
}

interface PageAuditResult {
  url: string;
  finalUrl: string;
  statusCode: number;
  score: number;
  grade: string;
  checks: AuditCheck[];
  title: { value: string; length: number; issues: string[] };
  metaDescription: { value: string; length: number; issues: string[] };
  h1: { count: number; texts: string[]; issues: string[] };
  headings: { h2: number; h3: number; h4: number; hierarchyIssues: string[] };
  wordCount: number;
  images: { total: number; noAlt: number; issues: string[] };
  links: { internal: number; external: number; total: number; issues: string[] };
  schema: { count: number; types: string[]; issues: string[] };
  performance: { compressible: boolean; hasCdn: boolean; issues: string[] };
  canonical: { present: boolean; value: string; issues: string[] };
  lang: { present: boolean; value: string; issues: string[] };
  robots: { present: boolean; value: string; issues: string[] };
  viewport: { present: boolean };
  favicon: { present: boolean };
  httpsOnly: { present: boolean; issues: string[] };
  mobileFriendly: { present: boolean; issues: string[] };
}

function StatusIcon({ status }: { status: AuditCheck['status'] }) {
  if (status === 'pass') return <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"><Check className="h-4 w-4" /></span>;
  if (status === 'fail') return <span className="flex h-6 w-6 items-center justify-center rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400"><X className="h-4 w-4" /></span>;
  if (status === 'warn') return <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400"><AlertCircle className="h-4 w-4" /></span>;
  return <span className="flex h-6 w-6 items-center justify-center rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-400"><Info className="h-4 w-4" /></span>;
}

function DetailCard({ icon: Icon, title, items, issues }: { icon: React.ElementType; title: string; items?: Array<[string, string]>; issues?: string[] }) {
  return (
    <div className="rounded-2xl border border-border bg-card/50 p-5">
      <div className="flex items-center gap-2">
        <Icon className="h-4 w-4 text-primary" />
        <h3 className="font-semibold text-foreground">{title}</h3>
      </div>
      {items && items.length > 0 && (
        <div className="mt-3 space-y-1.5">
          {items.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 text-sm">
              <span className="shrink-0 text-muted-foreground">{k}</span>
              <span className="truncate text-right text-foreground">{v || '—'}</span>
            </div>
          ))}
        </div>
      )}
      {issues && issues.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {issues.map((issue, i) => (
            <li key={i} className="flex items-start gap-2 text-sm text-rose-600 dark:text-rose-300/90">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>{issue}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function SeoPageAuditPage() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PageAuditResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    trackToolEvent('seo-page-audit', 'tool_view');
  }, []);

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    setResult(null);
    if (!url.trim()) { setError('Please enter a URL to audit.'); return; }
    trackToolEvent('seo-page-audit', 'tool_run');
    setLoading(true);
    try {
      const res = await fetch('/api/free-tools/seo-page-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim() }) });
      const data = await res.json();
      if (!res.ok) { setError(data?.error || 'Audit failed.'); return; }
      setResult(data.result);
      trackToolEvent('seo-page-audit', 'result_generated');
    } catch (err) {
      setError(getErrorMessage(err, 'Network error. Please try again.'));
    } finally {
      setLoading(false);
    }
  }

  function reset() { setUrl(''); setResult(null); setError(null); }

  const score = result?.score ?? 0;
  const gaugeColor =
    score >= 80 ? '#2E7D4F' : score >= 60 ? '#2F6B4C' :
    score >= 40 ? '#E0A94A' : '#B03A46';
  const failCount = result?.checks.filter((c) => c.status === 'fail').length ?? 0;
  const warnCount = result?.checks.filter((c) => c.status === 'warn').length ?? 0;

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <section className="text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-teal-700 dark:text-cyan-400">SEO Tool</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            Free SEO <span className="text-gradient">Audit &amp; SEO Score Checker</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Run a free website SEO audit on any URL. Check title tags, meta descriptions, headings, images, links, and schema, then get a 0–100 score with prioritized fixes
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card/50 p-6 backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="audit-url" className="text-sm font-medium text-foreground">Page URL to Audit</label>
              <div className="relative mt-2">
                <Gauge className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="audit-url"
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://yourwebsite.com/page"
                  className="w-full rounded-xl border border-border bg-muted/50 py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-primary/50 focus:ring-1 focus:ring-primary/30"
                />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#123527] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition hover:shadow-brand/45 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {loading ? 'Auditing…' : 'Run Audit'}
              </button>
              {result && (
                <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                  <RotateCcw className="h-3.5 w-3.5" /> New audit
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
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="shimmer h-20 rounded-2xl border border-border bg-card/50" />
            ))}
          </div>
        )}

        {result && (
          <div className="space-y-6">
            {/* Score hero */}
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
                  <p className="break-all text-sm text-muted-foreground">
                    <a href={result.finalUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-foreground">
                      {result.finalUrl} <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  </p>
                  <div className="mt-3 flex flex-wrap justify-center gap-3 md:justify-start">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                      <Check className="h-3.5 w-3.5" /> Pass
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                      <AlertCircle className="h-3.5 w-3.5" /> {warnCount} warnings
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/20 bg-rose-500/10 px-3 py-1 text-xs font-medium text-rose-700 dark:text-rose-300">
                      <X className="h-3.5 w-3.5" /> {failCount} failures
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/30 px-3 py-1 text-xs font-medium text-muted-foreground">
                      <FileText className="h-3.5 w-3.5" /> {result.wordCount.toLocaleString()} words
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Checklists */}
            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <div className="flex items-center gap-2">
                <ListTree className="h-5 w-5 text-primary" />
                <h2 className="text-lg font-semibold text-foreground">Audit Checks</h2>
              </div>
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {result.checks.map((c) => (
                  <div key={c.label} className="flex items-start gap-3 rounded-xl border border-border bg-muted/20 px-4 py-3">
                    <StatusIcon status={c.status} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground">{c.label}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{c.detail}</p>
                    </div>
                    {c.weight > 0 && c.status !== 'pass' && (
                      <span className={`shrink-0 text-[11px] font-semibold ${c.status === 'fail' ? 'text-rose-400' : 'text-amber-400'}`}>
                        −{c.status === 'fail' ? c.weight : Math.round(c.weight * 0.5)} pts
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* Detail cards */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              <DetailCard icon={Tag} title="Title Tag" items={[['Length', `${result.title.length} / 60 chars`]]} issues={result.title.issues} />
              <DetailCard icon={FileText} title="Meta Description" items={[['Length', `${result.metaDescription.length} / 160 chars`]]} issues={result.metaDescription.issues} />
              <DetailCard icon={ListTree} title="H1 & Headings" items={[['H1 count', String(result.h1.count)], ['H2 / H3 / H4', `${result.headings.h2} / ${result.headings.h3} / ${result.headings.h4}`]]} issues={[...result.h1.issues, ...result.headings.hierarchyIssues]} />
              <DetailCard icon={ImageIcon} title="Images" items={[['Total', String(result.images.total)], ['Missing alt', String(result.images.noAlt)]]} issues={result.images.issues} />
              <DetailCard icon={Link2} title="Links" items={[['Internal', String(result.links.internal)], ['External', String(result.links.external)], ['Total', String(result.links.total)]]} issues={result.links.issues} />
              <DetailCard icon={Braces} title="Structured Data" items={[['Blocks', String(result.schema.count)], ['Types', result.schema.types.join(', ') || 'None']]} issues={result.schema.issues} />
              <DetailCard icon={Gauge} title="Technical" items={[['HTTPS', result.httpsOnly.present ? 'Yes' : 'No'], ['Mobile viewport', result.viewport.present ? 'Yes' : 'No'], ['Compression', result.performance.compressible ? 'Yes' : 'No'], ['Language', result.lang.value || '—'], ['Canonical', result.canonical.present ? 'Yes' : 'No'], ['Robots', result.robots.value || 'Default']]} issues={[...result.httpsOnly.issues, ...result.performance.issues]} />
            </div>

            <ToolResultCTA
              tool="seo-page-audit"
              resultSummary={`SEO score ${score}/100 (${result.grade}) — ${failCount} failures and ${warnCount} warnings on ${result.finalUrl}.`}
            />
            <ToolFaq
              faqs={[
                { q: 'What does the SEO score mean?', a: 'A 0–100 roll-up of on-page checks (title, meta, headings, images, links, schema, technical). It measures page hygiene, not rankings — use it to prioritize fixes, not to predict positions.' },
                { q: 'How do I fix the failures automatically?', a: 'Create a free BlogPilot account and the Growth Engine turns each failure into a ranked opportunity — safe fixes like metadata apply in one click with a versioned rollback.' },
                { q: 'Is this audit the same as Google Search Console data?', a: 'No. This audits the page itself right now. Search Console shows how Google sees it over time — connect both for the full picture.' },
              ]}
            />
          </div>
        )}
      </div>
    </FreeToolLayout>
  );
}
