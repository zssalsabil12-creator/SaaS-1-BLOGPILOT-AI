'use client';

import { useMemo, useState } from 'react';
import { Check, Copy, FileText, ListChecks, Sparkles } from 'lucide-react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { ToolFaq, ToolResultCTA } from '@/components/free-tools/tool-result-cta';
import { analyzeAnswerReadiness, type AnswerOptimizerResult } from '@/lib/free-tools/geo-layer2';
import { trackToolEvent } from '@/lib/free-tools/tracking';

export default function AiAnswerOptimizerPage() {
  const [text, setText] = useState('');
  const [result, setResult] = useState<AnswerOptimizerResult | null>(null);
  const [copied, setCopied] = useState(false);

  const stats = useMemo(() => result ? [
    ['Words', result.wordCount],
    ['Sentences', result.sentenceCount],
    ['Headings', result.headingCount],
    ['Lists', result.listCount],
    ['Citation signals', result.citationSignals],
    ['Questions', result.questionCount],
  ] : [], [result]);

  function analyze() {
    const trimmed = text.trim();
    if (!trimmed) return;
    const next = analyzeAnswerReadiness(trimmed);
    setResult(next);
    trackToolEvent('ai-answer-optimizer', 'tool_run');
  }

  async function copyTemplate() {
    if (!result) return;
    await navigator.clipboard.writeText(result.answerBlockTemplate);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <section className="text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-violet-600 dark:text-violet-300">GEO / AI Answers</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">AI Answer Optimizer</h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Improve how clearly your content exposes direct answers, sections, lists, and evidence for AI-search extraction. This free tool uses transparent on-page heuristics — not a claim that any AI system will cite you
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card/50 p-6">
          <label htmlFor="answer-text" className="text-sm font-medium">Paste your article or answer</label>
          <textarea
            id="answer-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={14}
            placeholder={'Paste the text you want to improve...\n\nMarkdown headings and bullet lists are supported.'}
            className="mt-2 w-full rounded-xl border border-border bg-muted/50 px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20"
          />
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" onClick={analyze} disabled={!text.trim()} className="inline-flex items-center gap-2 rounded-xl bg-[#123527] px-6 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
              <Sparkles className="h-4 w-4" /> Optimize answer structure
            </button>
          </div>
        </section>

        {result && (
          <div className="space-y-6">
            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <div className="flex flex-col gap-5 md:flex-row md:items-center">
                <Score score={result.score} />
                <div className="min-w-0 flex-1">
                  <h2 className="text-xl font-bold">Answer-readiness score</h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    Higher means more of the observable structure and evidence signals measured by this diagnostic are present
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                    {stats.map(([label, value]) => (
                      <div key={String(label)} className="rounded-xl border border-border bg-muted/20 p-3 text-center">
                        <div className="text-lg font-bold tabular-nums">{String(value)}</div>
                        <div className="mt-1 text-[10px] text-muted-foreground">{String(label)}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <div className="flex items-center gap-2"><ListChecks className="h-5 w-5 text-primary" /><h2 className="text-lg font-semibold">Priority improvements</h2></div>
              <div className="mt-4 space-y-3">
                {result.issues.map((issue) => (
                  <div key={issue.title} className="rounded-xl border border-border bg-muted/20 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold">{issue.title}</h3>
                      <span className={
                        issue.severity === 'high'
                          ? 'rounded-full bg-rose-500/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-rose-700 dark:text-rose-300'
                          : issue.severity === 'medium'
                            ? 'rounded-full bg-amber-500/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300'
                            : 'rounded-full bg-sky-500/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-sky-700 dark:text-sky-300'
                      }>{issue.severity}</span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{issue.detail}</p>
                    <p className="mt-2 text-xs font-medium text-foreground">{issue.fix}</p>
                  </div>
                ))}
                {result.issues.length === 0 && (
                  <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm text-emerald-700 dark:text-emerald-300">
                    No priority gaps were detected by the current heuristic checks
                  </div>
                )}
              </div>
            </section>

            <div className="grid gap-6 md:grid-cols-2">
              <section className="rounded-2xl border border-border bg-card/50 p-6">
                <h2 className="flex items-center gap-2 text-lg font-semibold"><FileText className="h-5 w-5 text-primary" /> Recommended answer structure</h2>
                <ol className="mt-4 space-y-2">
                  {result.recommendedStructure.map((item, index) => (
                    <li key={item} className="flex items-start gap-3 text-sm">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">{index + 1}</span>
                      <span className="pt-0.5 text-muted-foreground">{item}</span>
                    </li>
                  ))}
                </ol>
              </section>

              <section className="rounded-2xl border border-border bg-card/50 p-6">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold">Answer block template</h2>
                  <button type="button" onClick={copyTemplate} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground hover:text-foreground">
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="mt-4 whitespace-pre-wrap rounded-xl bg-muted/50 p-4 text-xs leading-relaxed text-foreground">{result.answerBlockTemplate}</pre>
              </section>
            </div>

            <ToolResultCTA tool="ai-answer-optimizer" resultSummary={'Answer-readiness score ' + result.score + '/100 with ' + result.issues.length + ' prioritized improvements.'} />
          </div>
        )}

        <ToolFaq faqs={[
          { q: 'Does this tool use an AI model?', a: 'No. The free optimizer uses transparent structural heuristics so the result is reproducible and does not depend on an external model call.' },
          { q: 'Does a higher score guarantee AI citations?', a: 'No. It measures page structure and evidence signals only. Retrieval, ranking, freshness, competition, and product-specific systems remain outside this diagnostic.' },
          { q: 'Should I rewrite everything to satisfy AI systems?', a: 'No. Keep the content useful to people first. Use the suggestions to make direct answers, structure, and evidence clearer.' },
        ]} />
      </div>
    </FreeToolLayout>
  );
}

function Score({ score }: { score: number }) {
  return (
    <div className="relative flex h-32 w-32 shrink-0 items-center justify-center">
      <svg viewBox="0 0 120 120" className="h-32 w-32 -rotate-90" aria-hidden>
        <circle cx="60" cy="60" r="50" fill="none" strokeWidth="9" className="stroke-muted/30" />
        <circle cx="60" cy="60" r="50" fill="none" strokeWidth="9" strokeLinecap="round" stroke="currentColor" className="text-violet-500" strokeDasharray={(score / 100) * 314 + ' 314'} />
      </svg>
      <div className="absolute text-center">
        <div className="text-3xl font-black tabular-nums">{score}</div>
        <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">score</div>
      </div>
    </div>
  );
}
