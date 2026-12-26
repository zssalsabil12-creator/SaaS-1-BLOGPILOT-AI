'use client';

import React, { useState, useEffect } from 'react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { ToolResultCTA } from '@/components/free-tools/tool-result-cta';
import { trackToolEvent } from '@/lib/free-tools/tracking';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';
import {
  Network,
  Loader2,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  CircleCheck,
  AlertCircle,
  FileText,
  Globe,
  Layers } from 'lucide-react';

interface EntityNode {
  name: string;
  type: string;
  relationCount: number;
}

interface EntityEdge {
  source: string;
  relation: string;
  target: string;
  count: number;
}

interface EntityGraphResult {
  entities: EntityNode[];
  edges: EntityEdge[];
  totalRelations: number;
  providersUsed: string[];
  chunksAnalyzed: number;
  source: 'text' | 'url';
  recommendations: string[];
}

const typeColor: Record<string, string> = {
  Person: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 ring-rose-500/20',
  Organization: 'bg-cyan-500/10 text-teal-700 dark:text-cyan-300 ring-cyan-500/20',
  Topic: 'bg-violet-500/10 text-violet-700 dark:text-violet-300 ring-violet-500/20',
  Place: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-emerald-500/20',
  Product: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 ring-amber-500/20',
  Other: 'bg-muted/20 text-muted-foreground ring-border' };

export default function AiEntityGraphPage() {
  const [mode, setMode] = useState<'text' | 'url'>('text');
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<EntityGraphResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeEntity, setActiveEntity] = useState<string | null>(null);

  useEffect(() => {
    trackToolEvent('ai-entity-graph', 'tool_view');
  }, []);

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    setResult(null);
    setActiveEntity(null);
    if (mode === 'text' && !text.trim()) { setError('Please paste some text to extract entities from.'); return; }
    if (mode === 'url' && !url.trim()) { setError('Please enter a URL to analyze.'); return; }
    trackToolEvent('ai-entity-graph', 'tool_run');
    setLoading(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 60_000);
    try {
      const res = await fetch('/api/free-tools/ai-entity-graph', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mode === 'text' ? { text: text.trim() } : { url: url.trim() }),
        signal: controller.signal,
      });
      const data = await res.json();
      if (!res.ok) { setError(data?.error || 'Analysis failed.'); return; }
      setResult(data.result);
      trackToolEvent('ai-entity-graph', 'result_generated');
    } catch (err) {
      setError(controller.signal.aborted
        ? 'Entity graph generation timed out. Try shorter text or retry when the AI provider responds.'
        : getErrorMessage(err, 'Network error. Please try again.'));
    } finally {
      window.clearTimeout(timeoutId);
      setLoading(false);
    }
  }

  function reset() { setText(''); setUrl(''); setResult(null); setError(null); setActiveEntity(null); }

  const topEntities = result?.entities.slice(0, 9) ?? [];
  const edgesWith = (name: string) => (result?.edges ?? []).filter(
    (e) => e.source.toLowerCase() === name.toLowerCase() || e.target.toLowerCase() === name.toLowerCase(),
  );

  const fontScale = (relationCount: number, max: number) => Math.max(0.85, Math.min(1.35, 0.8 + (relationCount / max) * 0.55));
  const maxMentions = result ? Math.max(1, ...result.entities.map((e) => e.relationCount)) : 1;

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <section className="text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-fuchsia-400">AI Tools</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            AI Entity <span className="text-gradient">Graph</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Turn any text or page into a knowledge graph — the entities, people, products, and topics in your content, and how they connect. Review connected subjects and the relationships extracted from your content
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card/50 p-6 backdrop-blur-sm">
          <div className="mb-4 flex rounded-xl border border-border bg-muted/30 p-1">
            {(['text', 'url'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
                  mode === m ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {m === 'text' ? <FileText className="h-4 w-4" /> : <Globe className="h-4 w-4" />}
                {m === 'text' ? 'Paste text' : 'From URL'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'text' ? (
              <div>
                <label htmlFor="aeg-text" className="text-sm font-medium text-foreground">Your Content</label>
                <textarea
                  id="aeg-text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={7}
                  placeholder="Paste an article, transcript, or brief… (first 11,600 characters analyzed per scan)"
                  className="mt-2 w-full rounded-xl border border-border bg-muted/50 px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-fuchsia-400/50 focus:ring-1 focus:ring-fuchsia-400/30"
                />
              </div>
            ) : (
              <div>
                <label htmlFor="aeg-url" className="text-sm font-medium text-foreground">Page URL</label>
                <div className="relative mt-2">
                  <Globe className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="aeg-url"
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://yourwebsite.com/article"
                    className="w-full rounded-xl border border-border bg-muted/50 py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-fuchsia-400/50 focus:ring-1 focus:ring-fuchsia-400/30"
                  />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">The page text is extracted server-side and analyzed in chunks</p>
              </div>
            )}

            <div className="flex items-center justify-between">
              <button type="submit" disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#123527] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition hover:shadow-brand/45 disabled:cursor-not-allowed disabled:opacity-60">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {loading ? 'Building graph…' : 'Build Entity Graph'}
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
              <div className="flex items-center gap-2">
                <Network className="h-5 w-5 text-fuchsia-300" />
                <h2 className="text-lg font-semibold text-foreground">Entity Graph</h2>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  ['Entities', String(result.entities.length)],
                  ['Relations', String(result.totalRelations)],
                  ['Providers', result.providersUsed.length ? result.providersUsed.join(', ') : 'AI'],
                  ['Chunks', String(result.chunksAnalyzed)],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-border bg-muted/20 p-2.5 text-center">
                    <p className="text-lg font-bold tabular-nums text-foreground">{v}</p>
                    <p className="text-[10px] text-muted-foreground">{k}</p>
                  </div>
                ))}
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-3 rounded-xl border border-border bg-muted/20 p-6">
                {topEntities.map((e) => {
                  const active = activeEntity === e.name;
                  const related = edgesWith(e.name);
                  return (
                    <button
                      key={e.name}
                      type="button"
                      onClick={() => setActiveEntity(active ? null : e.name)}
                      className={`rounded-full px-4 py-2 text-sm font-semibold transition ${typeColor[e.type] || typeColor.Other} ${
                        active ? 'ring-2 ring-offset-1' : 'ring-1'
                      }`}
                      style={{ fontSize: `${14 * fontScale(e.relationCount, maxMentions)}px` }}
                    >
                      {e.name}
                      <span className="ml-1.5 opacity-60">{e.relationCount} rel.</span>
                    </button>
                  );
                })}
                {result.entities.length > 9 && (
                  <span className="text-xs text-muted-foreground">+{result.entities.length - 9} more entities</span>
                )}
              </div>

              {activeEntity && (
                <div className="mt-4 rounded-xl border border-fuchsia-400/20 bg-fuchsia-400/5 p-4">
                  <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-fuchsia-300">
                    <Layers className="h-4 w-4" /> Relations for “{activeEntity}”
                  </p>
                  <div className="max-h-64 space-y-1.5 overflow-y-auto">
                    {edgesWith(activeEntity).map((e, i) => (
                      <p key={i} className="text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">{e.source}</span> → {e.relation} →{' '}
                        <span className="font-medium text-foreground">{e.target}</span>
                        {e.count > 1 && <span className="ml-1 opacity-60">×{e.count}</span>}
                      </p>
                    ))}
                  </div>
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-foreground">All Entities</h2>
                <span className="text-xs text-muted-foreground">{result.entities.length} nodes</span>
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {result.entities.map((e) => (
                  <div key={e.name} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/20 px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{e.name}</p>
                      <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${typeColor[e.type] || typeColor.Other}`}>
                        {e.type}
                      </span>
                    </div>
                    <span className="shrink-0 text-sm font-bold tabular-nums text-muted-foreground">{e.relationCount} rel.</span>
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
            <ToolResultCTA
              tool="ai-entity-graph"
              resultSummary={`${result.entities.length} entities and ${result.totalRelations} relations mapped with ${result.recommendations.length} readability recommendations.`}
            />
          </div>
        )}
      </div>
    </FreeToolLayout>
  );
}