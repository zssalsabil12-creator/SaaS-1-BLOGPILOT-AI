'use client';

import React, { useState } from 'react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { ToolResultCTA } from '@/components/free-tools/tool-result-cta';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';
import {
  WandSparkles,
  Loader2,
  AlertTriangle,
  RotateCcw,
  Copy,
  Check,
  ClipboardPaste,
  RefreshCw,
  PenLine,
  Minimize2,
  UnfoldVertical,
  Scissors,
  Briefcase,
  MessagesSquare,
  Target,
  Building2,
  Flame,
  type LucideIcon,
} from 'lucide-react';

interface RewriteResult {
  output: string;
  wordsIn: number;
  wordsOut: number;
  readingLevelIn: string;
  readingLevelOut: string;
  mode: string;
  aiConfigured: boolean;
}

const MODES: { key: string; label: string; icon: LucideIcon; desc: string }[] = [
  { key: 'rewrite', label: 'Rewrite', icon: PenLine, desc: 'Fresh phrasing, same meaning' },
  { key: 'simplify', label: 'Simplify', icon: Minimize2, desc: 'Plain, easy-to-read' },
  { key: 'expand', label: 'Expand', icon: UnfoldVertical, desc: 'Add depth and detail' },
  { key: 'summarize', label: 'Summarize', icon: Scissors, desc: 'Concise key points' },
  { key: 'formal', label: 'Formal', icon: Briefcase, desc: 'Professional register' },
  { key: 'casual', label: 'Casual', icon: MessagesSquare, desc: 'Conversational tone' },
  { key: 'persuasive', label: 'Persuasive', icon: Target, desc: 'Compelling argument' },
  { key: 'professional', label: 'Professional', icon: Building2, desc: 'Polished business tone' },
  { key: 'creative', label: 'Creative', icon: Flame, desc: 'Vivid & engaging' },
];

const SAMPLE =
  'Content marketing is a strategic approach focused on creating and distributing valuable, relevant, and consistent content to attract and retain a clearly defined audience and, ultimately, to drive profitable customer action instead of pitching products or services directly.';

export default function AiRewriterPage() {
  const [text, setText] = useState('');
  const [mode, setMode] = useState('rewrite');
  const [tone, setTone] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<RewriteResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    if (text.trim().length < 20) { setError('Please enter at least 20 characters of text.'); return; }
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch('/api/free-tools/ai-rewriter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.trim(), mode, tone }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data?.error || 'Rewriting failed.'); return; }
      setResult(data);
    } catch (err) {
      setError(getErrorMessage(err, 'Network error. Please try again.'));
    } finally {
      setLoading(false);
    }
  }

  async function handleCopy() {
    if (!result) return;
    try { await navigator.clipboard.writeText(result.output); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {}
  }
  function reset() { setText(''); setMode('rewrite'); setTone(''); setResult(null); setError(null); }
  async function handlePaste() { try { const t = await navigator.clipboard.readText(); if (t) setText(t); } catch {} }

  const wordDelta = result ? result.wordsOut - result.wordsIn : 0;

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <section className="text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-fuchsia-400">AI Tool</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            AI Text Rewriter <span className="text-gradient">&amp; Paraphrasing Tool</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Rewrite, paraphrase, simplify, expand, or change the tone of text. Choose a mode and style, then review and refine the generated draft.
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card/50 p-6 backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Mode picker */}
            <div>
              <label className="text-sm font-medium text-foreground">Rewrite mode</label>
              <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
                {MODES.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setMode(m.key)}
                    className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-3 text-center transition ${
                      mode === m.key
                        ? 'border-fuchsia-400/40 bg-fuchsia-400/10 text-fuchsia-300'
                        : 'border-border bg-muted/20 text-muted-foreground hover:bg-muted hover:text-foreground'
                    }`}
                  >
                    <m.icon className="h-4 w-4" aria-hidden />
                    <span className="text-xs font-semibold">{m.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="rewrite-input" className="text-sm font-medium text-foreground">Original Text</label>
                <button type="button" onClick={handlePaste} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                  <ClipboardPaste className="h-3.5 w-3.5" /> Paste
                </button>
              </div>
              <textarea
                id="rewrite-input"
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={6}
                placeholder="Paste the text you want to rewrite…"
                className="mt-2 w-full resize-y rounded-xl border border-border bg-muted/50 px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-primary/50 focus:ring-1 focus:ring-primary/30"
              />
              <p className="mt-1 text-xs text-muted-foreground flex items-center justify-between">
                <span>Min 20 chars · {text.length.toLocaleString()} of 50,000</span>
                {text.length === 0 && (
                  <button type="button" onClick={() => setText(SAMPLE)} className="inline-flex items-center gap-1 text-fuchsia-400 hover:text-fuchsia-300">
                    <WandSparkles className="h-3.5 w-3.5" /> Try sample text
                  </button>
                )}
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label htmlFor="tone-input" className="text-sm font-medium text-foreground">Additional style (optional)</label>
                <input
                  id="tone-input"
                  type="text"
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  placeholder="e.g. friendly, witty, academic…"
                  className="mt-2 w-full rounded-xl border border-border bg-muted/50 px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-primary/50 focus:ring-1 focus:ring-primary/30"
                />
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-fuchsia-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-fuchsia-500/20 transition hover:shadow-fuchsia-400/40 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  {loading ? 'Rewriting…' : 'Rewrite'}
                </button>
                {result && (
                  <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                    <RotateCcw className="h-3.5 w-3.5" /> New
                  </button>
                )}
              </div>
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
            <p className="text-sm text-muted-foreground">Generating your rewrite…</p>
          </div>
        )}

        {result && (
          <section className="rounded-2xl border border-fuchsia-400/20 bg-card/50 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <WandSparkles className="h-5 w-5 text-fuchsia-300" />
                <h2 className="text-lg font-semibold text-foreground">Rewritten Output</h2>
              </div>
              <button onClick={handleCopy} className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/50 px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-3 text-xs">
              <span className="rounded-full border border-border bg-muted/30 px-3 py-1 text-muted-foreground">{result.wordsIn} → {result.wordsOut} words <span className={wordDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'}>{wordDelta >= 0 ? '+' : ''}{wordDelta}</span></span>
              <span className="rounded-full border border-border bg-muted/30 px-3 py-1 text-muted-foreground">Readability: {result.readingLevelIn} → {result.readingLevelOut}</span>
            </div>

            <div className="mt-4 rounded-xl border border-border bg-muted/20 p-5">
              <div className="whitespace-pre-wrap text-[15px] leading-relaxed text-foreground">{result.output}</div>
            </div>
          </section>
        )}
      </div>

      {result && (
        <ToolResultCTA tool="ai-rewriter" resultSummary={`Your AI Content Rewriter result is ready — review the breakdown above, then take the next step.`} />
      )}
    </FreeToolLayout>
  );
}
