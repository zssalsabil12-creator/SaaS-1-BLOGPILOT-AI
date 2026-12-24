'use client';

import React, { useState } from 'react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { ToolResultCTA } from '@/components/free-tools/tool-result-cta';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';
import {
  ListTree,
  Loader2,
  AlertTriangle,
  RotateCcw,
  Copy,
  Check,
  ClipboardPaste,
  Hash,
  Sparkles,
} from 'lucide-react';

interface SummaryResult {
  summary: string;
  paragraphs: number;
  wordsIn: number;
  wordsOut: number;
  charactersAnalyzed: number;
  truncatedInput: boolean;
  lengthTarget: { minWords: number; maxWords: number };
  meetsLengthTarget: boolean;
  keyPhrases: string[];
  format: string;
}

const SAMPLE =
  'Remote work has transformed the modern workplace in ways that would have been hard to predict a decade ago. Companies that embraced flexible arrangements report higher employee satisfaction and lower turnover. At the same time, distributed teams face real challenges around communication, culture, and collaboration. Successful organizations invest in clear async documentation, deliberate synchronous touchpoints, and tools that reduce friction. The data suggests that hybrid models, rather than fully remote or fully in-office setups, are becoming the most common and most sustainable long-term approach. As technology continues to improve, the boundaries between office and home are likely to keep blurring.';

export default function AiSummarizerPage() {
  const [text, setText] = useState('');
  const [format, setFormat] = useState('bullets');
  const [length, setLength] = useState('medium');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SummaryResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    if (text.trim().length < 30) { setError('Please enter at least 30 characters of text.'); return; }
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch('/api/free-tools/ai-summarizer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.trim(), format, length }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data?.error || 'Summarization failed.'); return; }
      setResult(data);
    } catch (err) {
      setError(getErrorMessage(err, 'Network error. Please try again.'));
    } finally {
      setLoading(false);
    }
  }

  async function handleCopy() { if (!result) return; try { await navigator.clipboard.writeText(result.summary); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {} }
  function reset() { setText(''); setFormat('bullets'); setLength('medium'); setResult(null); setError(null); }
  async function handlePaste() { try { const t = await navigator.clipboard.readText(); if (t) setText(t); } catch {} }

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <section className="text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-fuchsia-400">AI Tool</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            AI Text <span className="text-gradient">Summarizer</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Turn long articles, documents, or transcripts into clear bullet points, a short paragraph, or a one-line tl;dr. Instantly capture the key takeaways
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card/50 p-6 backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-sm font-medium text-foreground">Output format</label>
                <div className="mt-2 flex gap-2">
                  {[['bullets', 'Bullets'], ['paragraph', 'Paragraph'], ['tl;dr', 'TL;DR']].map(([k, l]) => (
                    <button key={k} type="button" onClick={() => setFormat(k)} className={`flex-1 rounded-xl border px-3 py-2 text-sm font-medium transition ${format === k ? 'border-fuchsia-400/40 bg-fuchsia-400/10 text-fuchsia-300' : 'border-border bg-muted/20 text-muted-foreground hover:bg-muted hover:text-foreground'}`}>
                      {l}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-foreground">Length</label>
                <div className="mt-2 flex gap-2">
                  {[['short', 'Short'], ['medium', 'Medium'], ['long', 'Long']].map(([k, l]) => (
                    <button key={k} type="button" onClick={() => setLength(k)} className={`flex-1 rounded-xl border px-3 py-2 text-sm font-medium transition ${length === k ? 'border-fuchsia-400/40 bg-fuchsia-400/10 text-fuchsia-300' : 'border-border bg-muted/20 text-muted-foreground hover:bg-muted hover:text-foreground'}`}>
                      {l}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="summ-input" className="text-sm font-medium text-foreground">Text to Summarize</label>
                <button type="button" onClick={handlePaste} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                  <ClipboardPaste className="h-3.5 w-3.5" /> Paste
                </button>
              </div>
              <textarea
                id="summ-input"
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={7}
                placeholder="Paste the article, transcript, or document here…"
                className="mt-2 w-full resize-y rounded-xl border border-border bg-muted/50 px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-primary/50 focus:ring-1 focus:ring-primary/30"
              />
              <p className="mt-1 text-xs text-muted-foreground flex items-center justify-between">
                <span>Min 30 chars · {text.length.toLocaleString()} of 50,000 characters</span>
                {text.length === 0 && (
                  <button type="button" onClick={() => setText(SAMPLE)} className="inline-flex items-center gap-1 text-fuchsia-400 hover:text-fuchsia-300">
                    <Sparkles className="h-3.5 w-3.5" /> Try sample text
                  </button>
                )}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">For cost control, up to the first 25,000 characters are analyzed per request. Longer text is flagged in the result.</p>
            </div>

            <div className="flex items-center justify-between">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-fuchsia-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-fuchsia-500/20 transition hover:shadow-fuchsia-400/40 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ListTree className="h-4 w-4" />}
                {loading ? 'Summarizing…' : 'Summarize'}
              </button>
              {result && (
                <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                  <RotateCcw className="h-3.5 w-3.5" /> New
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
          <div className="flex flex-col items-center gap-3 py-10">
            <Loader2 className="h-8 w-8 animate-spin text-fuchsia-400" />
            <p className="text-sm text-muted-foreground">Reading and condensing your text…</p>
          </div>
        )}

        {result && (
          <div className="space-y-6">
            <section className="rounded-2xl border border-fuchsia-400/20 bg-card/50 p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <ListTree className="h-5 w-5 text-fuchsia-300" />
                  <h2 className="text-lg font-semibold text-foreground">Summary</h2>
                </div>
                <button onClick={handleCopy} className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/50 px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>

              <div className="mt-4 flex flex-wrap gap-3 text-xs">
                <span className="rounded-full border border-border bg-muted/30 px-3 py-1 text-muted-foreground">{result.wordsIn.toLocaleString()} → {result.wordsOut.toLocaleString()} words</span>
                <span className="rounded-full border border-border bg-muted/30 px-3 py-1 text-muted-foreground">{Math.round((result.wordsOut / Math.max(1, result.wordsIn)) * 100)}% of analyzed text</span>
                <span className="rounded-full border border-border bg-muted/30 px-3 py-1 text-muted-foreground">Target: {result.lengthTarget.minWords}–{result.lengthTarget.maxWords} words</span>
              </div>
              {result.truncatedInput && (
                <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">
                  Only the first {result.charactersAnalyzed.toLocaleString()} characters were analyzed to keep this free request bounded. Split longer documents into parts to summarize the entire text.
                </p>
              )}
              {!result.meetsLengthTarget && (
                <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">
                  The AI output did not fully meet the selected length target. Review it for unnecessary detail before using it.
                </p>
              )}

              <div className="mt-4 rounded-xl border border-border bg-muted/20 p-5">
                {result.format === 'bullets' ? (
                  <ul className="space-y-2.5">
                    {result.summary.split('\n').filter((l) => l.trim()).map((line, i) => (
                      <li key={i} className="flex items-start gap-2 text-[15px] leading-relaxed text-foreground">
                        <Check className="mt-1 h-4 w-4 shrink-0 text-fuchsia-400" />
                        <span className="whitespace-pre-wrap">{line.replace(/^[-•]\s*/, '')}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-foreground">{result.summary}</p>
                )}
              </div>
            </section>

            {result.keyPhrases.length > 0 && (
              <section className="rounded-2xl border border-border bg-card/50 p-6">
                <div className="flex items-center gap-2">
                  <Hash className="h-4 w-4 text-primary" />
                  <h2 className="text-lg font-semibold text-foreground">Key Terms</h2>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {result.keyPhrases.map((p) => (
                    <span key={p} className="rounded-full border border-border bg-muted/30 px-3 py-1 text-xs font-medium text-muted-foreground">
                      {p}
                    </span>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      {result && (
        <ToolResultCTA tool="ai-summarizer" resultSummary={`Your AI Text Summarizer result is ready — review the breakdown above, then take the next step.`} />
      )}
    </FreeToolLayout>
  );
}
