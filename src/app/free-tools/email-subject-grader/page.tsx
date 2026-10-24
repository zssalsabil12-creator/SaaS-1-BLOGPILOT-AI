'use client';

import React, { useState } from 'react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { ToolResultCTA } from '@/components/free-tools/tool-result-cta';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';
import {
  Mail,
  Loader2,
  AlertTriangle,
  RotateCcw,
  Send,
  Check,
  AlertCircle,
  Sparkles,
  Copy,
  XCircle,
  Smile,
  User,
  Eye,
} from 'lucide-react';

interface SubjectCheck {
  label: string;
  ok: boolean;
  detail: string;
}

interface SubjectGraderResult {
  score: number;
  grade: string;
  stats: {
    chars: number;
    previewChars: number;
    words: number;
    emoji: boolean;
    personalization: boolean;
  };
  checks: SubjectCheck[];
  spamTriggers: string[];
  recommendations: string[];
  aiVerdictAvailable: boolean;
  aiVerdict?: string;
  alternatives: string[];
  method: string;
}

const GRADE_COLORS: Record<string, string> = {
  A: '#2E7D4F',
  B: '#2F6B4C',
  C: '#E0A94A',
  D: '#C2703A',
  F: '#B03A46',
};

export default function EmailSubjectGraderPage() {
  const [subject, setSubject] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SubjectGraderResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    setResult(null);
    if (subject.trim().length < 3) { setError('Please enter a subject line (at least 3 characters).'); return; }
    setLoading(true);
    try {
      const res = await fetch('/api/free-tools/email-subject-grader', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject: subject.trim() }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data?.error || 'Grading failed.'); return; }
      setResult(data.result);
    } catch (err) {
      setError(getErrorMessage(err, 'Network error. Please try again.'));
    } finally { setLoading(false); }
  }

  function reset() { setSubject(''); setResult(null); setError(null); }

  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); setCopied(text); setTimeout(() => setCopied(null), 1500); } catch {}
  }

  const score = result?.score ?? 0;
  const count = result ? (result.checks.filter((c) => c.ok).length) : 0;
  const total = result?.checks.length ?? 0;

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <section className="text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-fuchsia-400">Email Marketing</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            Email Subject Line <span className="text-gradient">Grader</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Paste a subject line, get a 0–100 open-worthy score with spam-flag detection, and 3 AI-written alternatives to test
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card/50 p-6 backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="subj-line" className="text-sm font-medium text-foreground">Subject Line</label>
              <div className="relative mt-2">
                <Mail className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="subj-line"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g. 5 secrets to double your open rate"
                  className="w-full rounded-xl border border-border bg-muted/50 py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-fuchsia-400/50 focus:ring-1 focus:ring-fuchsia-400/30"
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{Array.from(subject).length} chars · {subject.trim() ? subject.trim().split(/\s+/).length : 0} words</p>
            </div>
            <div className="flex items-center justify-between">
              <button type="submit" disabled={loading || subject.trim().length < 3} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#123527] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition hover:shadow-brand/45 disabled:cursor-not-allowed disabled:opacity-60">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {loading ? 'Grading…' : 'Grade Subject Line'}
              </button>
              {result && (
                <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                  <RotateCcw className="h-3.5 w-3.5" /> New grade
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
            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <div className="flex flex-col items-center gap-6 md:flex-row">
                <div className="relative flex h-40 w-40 shrink-0 items-center justify-center">
                  <svg viewBox="0 0 120 120" className="h-40 w-40 -rotate-90">
                    <circle cx="60" cy="60" r="52" fill="none" strokeWidth="10" className="stroke-muted/30" />
                    <circle cx="60" cy="60" r="52" fill="none" strokeWidth="10" strokeLinecap="round" stroke={GRADE_COLORS[result.grade]} strokeDasharray={`${(score / 100) * 326.7} 326.7`} />
                  </svg>
                  <div className="absolute flex flex-col items-center">
                    <span className="text-4xl font-extrabold tabular-nums">{score}</span>
                    <span className="text-xs font-bold uppercase tracking-widest" style={{ color: GRADE_COLORS[result.grade] }}>{result.grade}</span>
                  </div>
                </div>
                <div className="min-w-0 flex-1 text-center md:text-left">
                  <div className="flex flex-wrap items-center justify-center gap-2 md:justify-start">
                    <span className="inline-flex items-center gap-1 rounded-full bg-muted/40 px-3 py-1 text-xs text-muted-foreground"><Eye className="h-3 w-3" /> {result.stats.previewChars}/50 shown on mobile</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-muted/40 px-3 py-1 text-xs text-muted-foreground"><User className="h-3 w-3" /> {result.stats.personalization ? 'Personalized' : 'No name tag'}</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-muted/40 px-3 py-1 text-xs text-muted-foreground"><Smile className="h-3 w-3" /> {result.stats.emoji ? 'Emoji used' : 'No emoji'}</span>
                  </div>
                  <p className="mt-4 text-sm text-muted-foreground">
                    Passed {count}/{total} checks{result.spamTriggers.length > 0 && <span className="text-rose-700 dark:text-rose-300"> · {result.spamTriggers.length} spam trigger{result.spamTriggers.length > 1 ? 's' : ''}</span>}.
                  </p>
                  {result.aiVerdict && (
                    <p className="mt-3 rounded-xl border border-violet-500/20 bg-violet-500/5 px-4 py-3 text-sm text-violet-200">
                      <Sparkles className="mr-1 inline h-4 w-4 align-text-bottom" />{result.aiVerdict}
                    </p>
                  )}
                </div>
              </div>
            </section>

            {/* Checks */}
            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <h2 className="text-lg font-semibold text-foreground">Check-by-check</h2>
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {result.checks.map((c, i) => (
                  <div key={i} className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${c.ok ? 'border-emerald-500/20 bg-emerald-500/5' : 'border-amber-500/20 bg-amber-500/5'}`}>
                    {c.ok ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground">{c.label}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{c.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* AI alternatives */}
            {result.alternatives.length > 0 && (
              <section className="rounded-2xl border border-violet-400/20 bg-violet-400/5 p-6">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-violet-300" />
                  <h2 className="text-lg font-semibold text-foreground">AI Rewrites — try these</h2>
                </div>
                <div className="mt-4 grid gap-3">
                  {result.alternatives.map((alt, i) => (
                    <div key={i} className="flex items-center gap-3 rounded-xl border border-border bg-card/60 px-4 py-3">
                      <span className="text-lg font-bold text-violet-300">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate text-sm text-foreground">{alt}</span>
                      <button
                        type="button"
                        onClick={() => copy(alt)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-muted/30 px-3 py-1.5 text-xs text-muted-foreground transition hover:text-foreground"
                      >
                        {copied === alt ? <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                        {copied === alt ? 'Copied' : 'Copy'}
                      </button>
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
        <ToolResultCTA tool="email-subject-grader" resultSummary={`Your Email Subject Line Grader result is ready — review the breakdown above, then take the next step.`} />
      )}
    </FreeToolLayout>
  );
}