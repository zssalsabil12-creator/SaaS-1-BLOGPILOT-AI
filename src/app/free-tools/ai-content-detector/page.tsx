'use client';

import React, { useCallback, useState } from 'react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { ToolResultCTA } from '@/components/free-tools/tool-result-cta';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';
import {
  ScanSearch,
  Loader2,
  AlertTriangle,
  RotateCcw,
  Copy,
  Check,
  Bot,
  User,
  Shuffle,
  Wand2,
  Sparkles,
  ClipboardPaste,
} from 'lucide-react';

interface SentenceAnalysis {
  text: string;
  score: number;
  flag: 'likely_machine' | 'likely_human' | 'uncertain';
  reason: string;
}

interface DetectionResult {
  overall: { score: number; label: string; verdict: string };
  stats: {
    words: number;
    sentences: number;
    avgSentenceChars: number;
    vocabularyRichness: number;
    avgWordLen: number;
    repetitiveRate: number;
    punctuationRate: number;
    fillerRate: number;
  };
  flaggedSentences: SentenceAnalysis[];
  recommendations: string[];
  aiVerdictAvailable: boolean;
  aiVerdict?: string;
  method: string;
}

const SAMPLE =
  'The advancement of artificial intelligence has fundamentally transformed the landscape of modern industry. Organizations across every sector are now leveraging machine learning to optimize their operations and deliver enhanced value to their customers. It is important to note that this technological revolution brings with it significant opportunities as well as considerable challenges that must be carefully considered by all stakeholders. Furthermore, the integration of automated systems into daily workflows has created new paradigms for productivity and efficiency.';

export default function AiContentDetectorPage() {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DetectionResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    setResult(null);
    if (text.trim().length < 20) {
      setError('Please paste at least 20 characters of text to analyze.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/free-tools/ai-content-detector', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.trim() }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data?.error || 'Analysis failed.'); return; }
      setResult(data);
    } catch (err) {
      setError(getErrorMessage(err, 'Network error. Please try again.'));
    } finally {
      setLoading(false);
    }
  }

  function reset() { setText(''); setResult(null); setError(null); }
  async function handlePaste() { try { const t = await navigator.clipboard.readText(); if (t) setText(t); } catch {} }

  const score = result?.overall.score ?? 0;
  const label = result?.overall.label ?? '';
  const scoreColorGauge =
    score >= 80 ? '#B03A46' :
    score >= 65 ? '#C2703A' :
    score >= 45 ? '#E0A94A' :
    score >= 30 ? '#2E7D4F' :
    '#9FC4B0';
  const verdictBadge =
    score >= 80 ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300' :
    score >= 65 ? 'border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300' :
    score >= 45 ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300' :
    score >= 30 ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' :
    'border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300';

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <section className="text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-fuchsia-400">AI Tool</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            AI Content <span className="text-gradient">Detector</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Check text for patterns associated with AI-generated writing. Review the estimated score and sentence-level signals; results are not proof of authorship.
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card/50 p-6 backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="text-input" className="text-sm font-medium text-foreground">Text to Analyze</label>
                <button type="button" onClick={handlePaste} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                  <ClipboardPaste className="h-3.5 w-3.5" /> Paste
                </button>
              </div>
              <textarea
                id="text-input"
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={8}
                placeholder="Paste an article, blog post, essay, or any text here…"
                className="mt-2 w-full resize-y rounded-xl border border-border bg-muted/50 px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-primary/50 focus:ring-1 focus:ring-primary/30"
              />
              <p className="mt-1 text-xs text-muted-foreground flex items-center justify-between">
                <span>Min 20 chars · {text.length.toLocaleString()} of 50,000</span>
                {text.length === 0 && (
                  <button type="button" onClick={() => setText(SAMPLE)} className="inline-flex items-center gap-1 text-fuchsia-400 hover:text-fuchsia-300">
                    <Wand2 className="h-3.5 w-3.5" /> Try sample text
                  </button>
                )}
              </p>
            </div>
            <div className="flex items-center justify-between">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-fuchsia-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-fuchsia-500/20 transition hover:shadow-fuchsia-400/40 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanSearch className="h-4 w-4" />}
                {loading ? 'Analyzing…' : 'Detect AI'}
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
            {[1, 2, 3].map((i) => (
              <div key={i} className={`shimmer h-${i === 1 ? 40 : 24} rounded-2xl border border-border bg-card/50`} />
            ))}
          </div>
        )}

        {result && (
          <div className="space-y-6">
            {/* Overall score */}
            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <div className="flex flex-col items-center gap-6 md:flex-row">
                <div className="relative flex h-40 w-40 shrink-0 items-center justify-center">
                  <svg viewBox="0 0 120 120" className="h-40 w-40 -rotate-90">
                    <circle cx="60" cy="60" r="52" fill="none" strokeWidth="10" className="stroke-muted/30" />
                    <circle
                      cx="60" cy="60" r="52" fill="none" strokeWidth="10" strokeLinecap="round"
                      stroke={scoreColorGauge}
                      strokeDasharray={`${(score / 100) * 326.7} 326.7`}
                    />
                  </svg>
                  <div className="absolute flex flex-col items-center">
                    <span className="text-4xl font-extrabold tabular-nums">{score}</span>
                    <span className="text-[10px] uppercase tracking-widest text-muted-foreground">/100</span>
                  </div>
                </div>
                <div className="text-center md:text-left">
                  <span className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-semibold ${verdictBadge}`}>
                    {label === 'Human' || label === 'Likely Human' ? <User className="h-4 w-4" /> : label === 'AI' || label === 'Likely AI' ? <Bot className="h-4 w-4" /> : <Shuffle className="h-4 w-4" />}
                    {result.overall.verdict}
                  </span>
                  <p className="mt-3 text-sm text-muted-foreground max-w-xl">{result.overall.verdict}</p>
                  {result.aiVerdictAvailable && result.method === 'ai_blended' && (
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-fuchsia-400">
                      <Sparkles className="h-3.5 w-3.5" /> Refined with AI analysis
                    </p>
                  )}
                </div>
              </div>

              {/* Stats grid */}
              <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {[
                  { label: 'Words', value: result.stats.words.toLocaleString(), pct: null },
                  { label: 'Sentences', value: result.stats.sentences.toLocaleString(), pct: null },
                  { label: 'Avg sentence', value: `${result.stats.avgSentenceChars.toFixed(1)} chars`, pct: null },
                  { label: 'Vocabulary diversity', value: `${Math.round(result.stats.vocabularyRichness * 100)}%`, pct: result.stats.vocabularyRichness },
                  { label: 'Avg word length', value: result.stats.avgWordLen.toFixed(1), pct: null },
                  { label: 'Sentence variance (burstiness)', value: result.stats.repetitiveRate ? (result.stats.repetitiveRate > 0.12 ? 'Low' : 'Normal') : 'Normal', pct: null },
                ].map((s) => (
                  <div key={s.label} className="rounded-xl border border-border bg-muted/20 p-3 text-center">
                    <p className="text-lg font-bold text-foreground">{s.value}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{s.label}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Sentence-level flags */}
            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <h2 className="text-lg font-semibold text-foreground">Highlighted Sentences</h2>
              <p className="mt-1 text-sm text-muted-foreground">Sentences flagged toward one source over another</p>
              <div className="mt-4 space-y-2">
                {result.flaggedSentences.length === 0 && (
                  <p className="text-sm text-muted-foreground">No clearly flagged sentences found</p>
                )}
                {result.flaggedSentences.map((s, i) => (
                  <div key={i} className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${
                    s.flag === 'likely_machine'
                      ? 'border-orange-500/20 bg-orange-500/5'
                      : s.flag === 'likely_human'
                        ? 'border-teal-500/20 bg-teal-500/5'
                        : 'border-border bg-muted/20'
                  }`}>
                    <div className="mt-0.5 shrink-0">
                      {s.flag === 'likely_machine' ? <Bot className="h-4 w-4 text-orange-400" /> : s.flag === 'likely_human' ? <User className="h-4 w-4 text-teal-400" /> : <Shuffle className="h-4 w-4 text-muted-foreground" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-foreground">{s.text}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{s.reason}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                      s.flag === 'likely_machine' ? 'bg-orange-500/10 text-orange-300' : s.flag === 'likely_human' ? 'bg-teal-500/10 text-teal-300' : 'bg-muted text-muted-foreground'
                    }`}>
                      {s.score}/100
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Recommendations */}
            <section className="rounded-2xl border border-fuchsia-400/20 bg-fuchsia-400/5 p-6">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-fuchsia-300" />
                <h2 className="text-lg font-semibold text-foreground">Improve Natural Feel</h2>
              </div>
              <ul className="mt-4 space-y-2">
                {result.recommendations.map((r, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-fuchsia-400" />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </div>

      {result && (
        <ToolResultCTA tool="ai-content-detector" resultSummary={`Your AI Content Detector result is ready — review the breakdown above, then take the next step.`} />
      )}
    </FreeToolLayout>
  );
}
