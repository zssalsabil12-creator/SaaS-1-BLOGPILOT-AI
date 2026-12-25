'use client';

import React, { useState } from 'react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { ToolResultCTA } from '@/components/free-tools/tool-result-cta';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';
import {
  BadgeCheck,
  Loader2,
  AlertTriangle,
  RotateCcw,
  Send,
  Check,
  AlertCircle,
  XCircle,
  FileJson,
  Linkedin,
  Sparkles,
  Info,
} from 'lucide-react';

type Mode = 'code' | 'url';

interface SchemaIssue {
  level: 'error' | 'warning' | 'info';
  message: string;
}

interface SchemaEntry {
  raw: string;
  types: string[];
  issueCount: number;
  issues: SchemaIssue[];
  richResultHint?: string;
}

interface SchemaValidatorResult {
  mode: 'url' | 'code';
  source?: string;
  blocks: number;
  parsed: number;
  entries: SchemaEntry[];
  errors: number;
  warnings: number;
  infos: number;
  pass: boolean;
  score: number;
}

const DEFAULT_JSON = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: 'Your headline here',
  author: { '@type': 'Person', name: 'Jane Doe' },
  datePublished: '2026-09-01',
  image: 'https://example.com/cover.jpg',
};

export default function SchemaValidatorPage() {
  const [mode, setMode] = useState<Mode>('code');
  const [code, setCode] = useState(JSON.stringify(DEFAULT_JSON, null, 2));
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SchemaValidatorResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    setResult(null);
    if (mode === 'code' && !code.trim()) { setError('Paste some JSON-LD to validate.'); return; }
    if (mode === 'url' && !url.trim()) { setError('Enter a URL to extract schema from.'); return; }
    setLoading(true);
    try {
      const res = await fetch('/api/free-tools/schema-validator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mode === 'code' ? { inputType: 'code', code } : { inputType: 'url', url: url.trim() }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data?.error || 'Validation failed.'); return; }
      setResult(data.result);
    } catch (err) {
      setError(getErrorMessage(err, 'Network error. Please try again.'));
    } finally { setLoading(false); }
  }

  function reset() { setResult(null); setError(null); }

  const score = result?.score ?? 0;
  const passColor = result ? (result.pass ? '#2E7D4F' : '#B03A46') : '#2F6B4C';

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <section className="text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-blue-400">Technical SEO</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            JSON-LD Schema <span className="text-gradient">Validator</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Check JSON-LD for parse errors, missing required properties, wrong types, and rich-result eligibility — paste code or point it at any URL
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card/50 p-6 backdrop-blur-sm">
          <div className="flex items-center gap-2">
            {(['code', 'url'] as Mode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => { setMode(m); setError(null); }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium transition ${mode === m ? 'bg-[#123527] text-white' : 'border border-border bg-muted/30 text-muted-foreground hover:text-foreground'}`}
              >
                {m === 'code' ? <FileJson className="h-4 w-4" /> : <Linkedin className="h-4 w-4" />}
                {m === 'code' ? 'Paste JSON-LD' : 'Check a URL'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            {mode === 'code' ? (
              <div>
                <label htmlFor="schema-code" className="text-sm font-medium text-foreground">JSON-LD Code</label>
                <textarea
                  id="schema-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  rows={12}
                  spellCheck={false}
                  className="mt-2 w-full rounded-xl border border-border bg-muted/50 p-4 font-mono text-xs text-foreground outline-none transition focus:border-blue-400/50 focus:ring-1 focus:ring-blue-400/30"
                />
              </div>
            ) : (
              <div>
                <label htmlFor="schema-url" className="text-sm font-medium text-foreground">Page URL</label>
                <div className="relative mt-2">
                  <FileJson className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="schema-url"
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://yourwebsite.com/a-page"
                    className="w-full rounded-xl border border-border bg-muted/50 py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-blue-400/50 focus:ring-1 focus:ring-blue-400/30"
                  />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">We fetch the page and validate every application/ld+json block</p>
              </div>
            )}

            <div className="flex items-center justify-between">
              <button type="submit" disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#123527] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition hover:shadow-brand/45 disabled:cursor-not-allowed disabled:opacity-60">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4" />}
                {loading ? 'Validating…' : 'Validate Schema'}
              </button>
              {result && (
                <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                  <RotateCcw className="h-3.5 w-3.5" /> Validate another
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
            {[1, 2].map((i) => <div key={i} className="shimmer h-24 rounded-2xl border border-border bg-card/50" />)}
          </div>
        )}

        {result && (
          <div className="space-y-6">
            {/* Summary */}
            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <div className="flex flex-col items-center gap-6 md:flex-row">
                <div className="relative flex h-40 w-40 shrink-0 items-center justify-center">
                  <svg viewBox="0 0 120 120" className="h-40 w-40 -rotate-90">
                    <circle cx="60" cy="60" r="52" fill="none" strokeWidth="10" className="stroke-muted/30" />
                    <circle cx="60" cy="60" r="52" fill="none" strokeWidth="10" strokeLinecap="round" stroke={passColor} strokeDasharray={`${(score / 100) * 326.7} 326.7`} />
                  </svg>
                  <div className="absolute flex flex-col items-center">
                    <span className="text-4xl font-extrabold tabular-nums">{score}</span>
                    <span className="text-xs font-bold uppercase tracking-widest" style={{ color: passColor }}>{result.pass ? 'Valid' : 'Issues'}</span>
                  </div>
                </div>
                <div className="min-w-0 flex-1 text-center md:text-left">
                  {result.source && <p className="break-all text-xs text-muted-foreground">{result.source}</p>}
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[
                      ['Blocks', String(result.blocks)],
                      ['Parsed', String(result.parsed)],
                      ['Errors', String(result.errors)],
                      ['Warnings', String(result.warnings)],
                    ].map(([k, v]) => (
                      <div key={k} className={`rounded-xl border bg-muted/20 p-2.5 text-center ${k === 'Errors' && result.errors > 0 ? 'border-rose-500/30' : 'border-border'}`}>
                        <p className={`text-lg font-bold ${k === 'Errors' && result.errors > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-foreground'}`}>{v}</p>
                        <p className="text-[10px] text-muted-foreground">{k}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* Entries */}
            <div className="space-y-4">
              {result.entries.map((entry, ei) => {
                const isOpen = expanded === ei;
                const errCount = entry.issues.filter((i) => i.level === 'error').length;
                const warnCount = entry.issues.filter((i) => i.level === 'warning').length;
                return (
                  <section key={ei} className="rounded-2xl border border-border bg-card/50 p-6">
                    <button type="button" onClick={() => setExpanded(isOpen ? null : ei)} className="flex w-full items-center justify-between gap-3 text-left">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-foreground">Schema block {ei + 1}</span>
                        {entry.types.map((t) => (
                          <span key={t} className="rounded-full bg-violet-500/10 px-2.5 py-0.5 text-xs font-medium text-violet-300">{t}</span>
                        ))}
                        {entry.richResultHint && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/10 px-2.5 py-0.5 text-xs text-blue-300"><Sparkles className="h-3 w-3" /> {entry.richResultHint}</span>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {errCount > 0 && <span className="rounded-full bg-rose-500/10 px-2.5 py-0.5 text-xs font-semibold text-rose-300">{errCount} errors</span>}
                        {warnCount > 0 && <span className="rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">{warnCount} warnings</span>}
                        {errCount === 0 && warnCount === 0 && <Check className="h-4 w-4 text-emerald-400" />}
                      </div>
                    </button>

                    <div className="mt-4 space-y-2">
                      {entry.issues.map((issue, ii) => (
                        <div key={ii} className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                          issue.level === 'error' ? 'border-rose-500/20 bg-rose-500/5 text-rose-300'
                            : issue.level === 'warning' ? 'border-amber-500/20 bg-amber-500/5 text-amber-300'
                            : 'border-sky-500/20 bg-sky-500/5 text-sky-300'
                        }`}>
                          {issue.level === 'error' ? <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : issue.level === 'warning' ? <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                          <span>{issue.message}</span>
                        </div>
                      ))}
                      {entry.issues.length === 0 && <p className="text-xs text-emerald-400">No issues found — this block looks good</p>}
                    </div>

                    {isOpen && (
                      <pre className="mt-4 max-h-72 overflow-auto rounded-xl border border-border bg-muted/40 p-4 font-mono text-[11px] leading-relaxed text-foreground/80">{entry.raw}</pre>
                    )}
                  </section>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {result && (
        <ToolResultCTA tool="schema-validator" resultSummary={`Your Schema Markup Validator result is ready — review the breakdown above, then take the next step.`} />
      )}
    </FreeToolLayout>
  );
}