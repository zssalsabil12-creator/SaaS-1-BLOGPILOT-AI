'use client';

import React, { useState } from 'react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { ToolResultCTA } from '@/components/free-tools/tool-result-cta';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';
import {
  Languages,
  Loader2,
  AlertTriangle,
  RotateCcw,
  Send,
  Check,
  AlertCircle,
  Sparkles,
  Users,
  Lightbulb,
  MessageCircle,
} from 'lucide-react';

type ToneLabel = 'Formal' | 'Professional' | 'Conversational' | 'Casual' | 'Urgent' | 'Playful';
type Sentiment = 'positive' | 'neutral' | 'negative';

interface ToneResult {
  tone: {
    label: ToneLabel;
    formality: number;
    confidence: number;
  };
  sentiment: { label: Sentiment; score: number };
  stats: {
    words: number;
    sentences: number;
    avgSentenceLen: number;
    contractionsPerSentence: number;
    exclamationRate: number;
    questionRate: number;
    hedgingRate: number;
    powerWords: number;
    emojiPresent: boolean;
    allCapsWords: string[];
  };
  personalitySignals: Array<{ label: string; detail: string }>;
  audienceFit: string;
  styleTips: string[];
  aiEnhancementAvailable: boolean;
  aiEnhancement?: string;
  method: string;
}

const TONE_COLORS: Record<ToneLabel, string> = {
  Formal: 'text-muted-foreground',
  Professional: 'text-muted-foreground',
  Conversational: 'from-cyan-400 to-sky-500',
  Casual: 'text-brand',
  Urgent: 'from-amber-400 to-orange-500',
  Playful: 'from-fuchsia-400 to-pink-500',
};

const SENTIMENT_COLORS: Record<Sentiment, string> = {
  positive: 'text-emerald-600 dark:text-emerald-400',
  neutral: 'text-sky-600 dark:text-sky-400',
  negative: 'text-rose-600 dark:text-rose-400',
};

export default function AiToneAnalyzerPage() {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ToneResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    setResult(null);
    if (text.trim().length < 20) { setError('Please enter at least 20 characters of text to analyze.'); return; }
    setLoading(true);
    try {
      const res = await fetch('/api/free-tools/ai-tone-analyzer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.trim() }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data?.error || 'Analysis failed.'); return; }
      setResult(data.result);
    } catch (err) {
      setError(getErrorMessage(err, 'Network error. Please try again.'));
    } finally { setLoading(false); }
  }

  function reset() { setText(''); setResult(null); setError(null); }

  const formalityLabel = result ? (result.tone.formality >= 78 ? 'Highly formal' : result.tone.formality >= 60 ? 'Mostly formal' : result.tone.formality <= 35 ? 'Relaxed & casual' : 'Balanced') : '';

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <section className="text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-fuchsia-400">AI Writing</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            AI Tone & <span className="text-gradient">Style Analyzer</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Paste any copy and get an instant voice profile — tone, formality, sentiment, personality signals, and the audience your style speaks to
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card/50 p-6 backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="tone-text" className="text-sm font-medium text-foreground">Text to Analyze</label>
              <div className="relative mt-2">
                <MessageCircle className="absolute left-4 top-4 h-4 w-4 text-muted-foreground" />
                <textarea
                  id="tone-text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={7}
                  placeholder={'Paste a paragraph, landing page copy, email, or social post here…\n\n"Ready to double your traffic? Our tool does the heavy lifting so you don\u2019t have to — try it free today!"'}
                  className="w-full rounded-xl border border-border bg-muted/50 py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-fuchsia-400/50 focus:ring-1 focus:ring-fuchsia-400/30"
                />
              </div>
              <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                <span>{text.length} / 50,000</span>
                <span>min {text.length >= 20 ? <Check className="inline h-3 w-3 text-emerald-600 dark:text-emerald-400" /> : '20 chars'}</span>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <button type="submit" disabled={loading || text.trim().length < 20} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#123527] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition hover:shadow-brand/45 disabled:cursor-not-allowed disabled:opacity-60">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Languages className="h-4 w-4" />}
                {loading ? 'Analyzing…' : 'Analyze Tone'}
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
            {[1, 2, 3].map((i) => <div key={i} className="shimmer h-24 rounded-2xl border border-border bg-card/50" />)}
          </div>
        )}

        {result && (
          <div className="space-y-6">
            {/* Tone + formality */}
            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <div className="flex flex-col items-center gap-6 md:flex-row">
                <div className="relative flex h-44 w-44 shrink-0 items-center justify-center">
                  <div className={`flex h-36 w-36 flex-col items-center justify-center rounded-full bg-gradient-to-br ${TONE_COLORS[result.tone.label]} shadow-xl`}>
                    <span className="text-sm font-extrabold uppercase tracking-widest text-white">{result.tone.label}</span>
                    <span className="mt-1 text-xs font-semibold text-slate-900/70">{formalityLabel}</span>
                    <span className="mt-2 text-2xl font-extrabold tabular-nums text-white">{result.tone.formality}</span>
                  </div>
                </div>
                <div className="min-w-0 flex-1 text-center md:text-left">
                  <div className="flex flex-wrap items-center justify-center gap-2 md:justify-start">
                    <span className="rounded-full bg-fuchsia-500/10 px-3 py-1 text-xs font-semibold text-fuchsia-300">Sentiment: <span className={SENTIMENT_COLORS[result.sentiment.label]}>{result.sentiment.label}</span> ({result.sentiment.score > 0 ? '+' : ''}{result.sentiment.score})</span>
                    <span className="rounded-full bg-muted/40 px-3 py-1 text-xs text-muted-foreground">{Math.round(result.tone.confidence * 100)}% confidence</span>
                    <span className="rounded-full bg-muted/40 px-3 py-1 text-xs text-muted-foreground">method: {result.method === 'ai_blended' ? 'heuristic + AI' : 'heuristic'}</span>
                  </div>
                  <div className="mt-5">
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">Casual</span>
                      <span className="text-foreground font-semibold">Formality</span>
                      <span className="text-muted-foreground">Formal</span>
                    </div>
                    <div className="relative mt-2 h-2.5 rounded-full bg-muted/30">
                      <div className="absolute inset-y-0 rounded-full bg-brand" style={{ width: `${result.tone.formality}%` }} />
                      <div className="absolute top-1/2 h-4 w-1 -translate-y-1/2 rounded-full bg-white shadow" style={{ left: `${result.tone.formality}%` }} />
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Stats */}
            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <h2 className="text-lg font-semibold text-foreground">Text Stats</h2>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  ['Words', String(result.stats.words)],
                  ['Sentences', String(result.stats.sentences)],
                  ['Avg sentence', `${result.stats.avgSentenceLen} words`],
                  ['Power words', String(result.stats.powerWords)],
                  ['Contractions/sent', result.stats.contractionsPerSentence.toFixed(2)],
                  ['Exclamations/sent', result.stats.exclamationRate.toFixed(2)],
                  ['Questions/sent', result.stats.questionRate.toFixed(2)],
                  ['Hedging rate', `${(result.stats.hedgingRate * 100).toFixed(1)}%`],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-border bg-muted/20 p-3">
                    <p className="text-lg font-bold tabular-nums text-foreground">{v}</p>
                    <p className="text-[10px] text-muted-foreground">{k}</p>
                  </div>
                ))}
              </div>
              {(result.stats.emojiPresent || result.stats.allCapsWords.length > 0) && (
                <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1 rounded-full bg-muted/40 px-2.5 py-0.5">{result.stats.emojiPresent ? 'Emoji: yes' : 'Emoji: no'}</span>
                  {result.stats.allCapsWords.length > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2.5 py-0.5 text-amber-300">CAPSLOCK: {result.stats.allCapsWords.join(', ')}</span>}
                </p>
              )}
            </section>

            {/* Personality + audience */}
            <div className="grid gap-4 lg:grid-cols-2">
              <section className="rounded-2xl border border-border bg-card/50 p-6">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-fuchsia-400" />
                  <h2 className="text-lg font-semibold text-foreground">Personality Signals</h2>
                </div>
                <ul className="mt-4 space-y-2.5">
                  {result.personalitySignals.map((s, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-sm">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-fuchsia-400" />
                      <span>
                        <span className="font-medium text-foreground">{s.label}</span>
                        <span className="block text-xs text-muted-foreground">{s.detail}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="rounded-2xl border border-border bg-card/50 p-6">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-sky-400" />
                  <h2 className="text-lg font-semibold text-foreground">Audience Fit</h2>
                </div>
                <p className="mt-4 rounded-xl border border-sky-500/20 bg-sky-500/5 px-4 py-3 text-sm text-sky-200">{result.audienceFit}</p>
                <div className="mt-5 flex items-start gap-2.5">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
                  <p className="text-xs text-muted-foreground">Match your tone to the platform: formal for LinkedIn whitepapers, casual for TikTok captions, urgent for limited-time offers</p>
                </div>
              </section>
            </div>

            {/* Style tips */}
            <section className="rounded-2xl border border-blue-400/20 bg-blue-400/5 p-6">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-blue-300" />
                <h2 className="text-lg font-semibold text-foreground">Style Tips</h2>
              </div>
              <ul className="mt-4 space-y-2">
                {result.styleTips.map((t, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
              {result.aiEnhancement && (
                <div className="mt-5 rounded-xl border border-violet-500/20 bg-violet-500/5 p-4">
                  <p className="flex items-center gap-2 text-sm font-semibold text-brand">
                    <Sparkles className="h-4 w-4" /> AI deep-dive
                  </p>
                  <p className="mt-2 text-sm text-muted-foreground">{result.aiEnhancement}</p>
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {result && (
        <ToolResultCTA tool="ai-tone-analyzer" resultSummary={`Your AI Tone & Style Analyzer result is ready — review the breakdown above, then take the next step.`} />
      )}
    </FreeToolLayout>
  );
}