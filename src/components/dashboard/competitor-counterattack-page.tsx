'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Loader2, Swords, Plus, Trash2, RefreshCw, Play, Eye, ArrowLeft, Pause, CheckCircle2 } from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { cn } from '@/lib/utils';
import { PageHeader, IntelligenceLoopBreadCrumb } from './dashboard-primitives';

interface TrackedCompetitor {
  id: string;
  domain: string;
  name: string | null;
  siteId: string | null;
  enabled: boolean;
  lastAnalyzedAt: string | null;
  lastAnalysisStatus: string | null;
  lastAnalysisError: string | null;
  insightCount: number;
}

interface InsightRow {
  id: string;
  keyword: string;
  competitorUrl: string | null;
  position: number | null;
  userPosition: number | null;
  title: string | null;
  headings: string[];
  wordCount: number | null;
  hasFaq: boolean;
  hasTable: boolean;
  hasComparison: boolean;
  hasPricing: boolean;
  hasCta: boolean;
  commercialIntent: string | null;
  source: string;
  capturedAt: string;
  previousPosition: number | null;
  previousCapturedAt: string | null;
  movement: number | null;
  evidence: Record<string, unknown>;
  ageDays: number;
  stale: boolean;
}

interface PlanAction {
  kind: string;
  label: string;
  executable: boolean;
  tab?: 'generate-article' | 'editor' | 'monetization' | 'opportunities' | 'content-strategy';
  storage?: { key: string; value: string };
  executeAction?: 'generate-meta' | 'optimize-title' | 'affiliate-match' | 'refresh-brief' | 'publish-check';
  articleId?: string;
  reason: string;
  effort: string;
}

interface PlanGap {
  type: string;
  title: string;
  keyword: string;
  explanation: string;
  aiExplanation: string | null;
  aiWhatToCheck: string[];
  evidence: Record<string, string | number | null>;
  impact: number;
  actionType: string;
}

interface CounterattackPlan {
  competitorId: string | null;
  domain: string;
  keyword: string | null;
  headline: string;
  summary: string;
  gaps: PlanGap[];
  actions: PlanAction[];
  freshness: { newest: string | null; oldest: string | null; stale: boolean };
  opportunities: { created: number; updated: number; reactivated: number; expired: number; active: number };
  honestLimits: string[];
  aiPowered: boolean;
  // Legacy fields (kept for compatibility).
  contentOpportunities: string[];
  commercialKeywords: string[];
  aiVisibilityGaps: string[];
  refreshes: string[];
  authorityMoves: string[];
}

function FreshnessBadge({ at, stale }: { at: string | null; stale?: boolean }) {
  if (!at) return <Badge variant="outline" className="text-[10px]">never analyzed</Badge>;
  const formatted = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(at));

  return (
    <Badge variant="outline" className={cn('text-[10px]', stale && 'border-amber-500/40 text-amber-400')}>
      analyzed {formatted}
    </Badge>
  );
}

export function CompetitorCounterattackPage() {
  const setDashboardTab = useAppStore((s) => s.setDashboardTab);
  const openEditor = useAppStore((s) => s.openEditor);
  const [competitors, setCompetitors] = useState<TrackedCompetitor[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [domain, setDomain] = useState('');
  const [adding, setAdding] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [insights, setInsights] = useState<InsightRow[]>([]);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [plan, setPlan] = useState<CounterattackPlan | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [planKeyword, setPlanKeyword] = useState('');
  const [drawerGap, setDrawerGap] = useState<PlanGap | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [execResult, setExecResult] = useState<Record<string, string>>({});
  const [execBusy, setExecBusy] = useState<string | null>(null);

  const selected = competitors.find((c) => c.id === selectedId) ?? null;

  const loadCompetitors = useCallback(async (signal?: AbortSignal) => {
    setListLoading(true);
    try {
      const res = await fetch('/api/growth/competitors', { signal });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Failed to load competitors');
      const list = json.data.competitors as TrackedCompetitor[];
      setCompetitors(list);
      return list;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'Failed to load competitors' });
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    const c = new AbortController();
    loadCompetitors(c.signal).then((list) => {
      // Deep link: select a tracked competitor (?tab=competitors&competitor=<domain>).
      try {
        const domain = useAppStore.getState().consumeParams().competitor;
        if (domain && list) {
          const match = list.find((t) => t.domain.toLowerCase() === domain);
          if (match) {
            selectCompetitor(match.id);
          } else if (domain.length >= 3) {
            setDomain(domain);
          }
        }
      } catch { /* params unavailable */ }
    });
    return () => c.abort();
  }, [loadCompetitors]);

  const loadInsights = useCallback(async (id: string, signal?: AbortSignal) => {
    setInsightsLoading(true);
    try {
      const res = await fetch(`/api/growth/competitors/${id}/insights?limit=30`, { signal });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Failed to load insights');
      setInsights(json.data.insights as InsightRow[]);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'Failed to load insights' });
    } finally {
      setInsightsLoading(false);
    }
  }, []);

  const selectCompetitor = (id: string) => {
    setSelectedId(id);
    setPlan(null);
    setPlanKeyword('');
    setExecResult({});
    loadInsights(id);
  };

  const addCompetitor = async () => {
    if (domain.trim().length < 3 || adding) return;
    setAdding(true);
    setMessage(null);
    try {
      const res = await fetch('/api/growth/competitors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: domain.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Failed to track competitor');
      setDomain('');
      await loadCompetitors();
      const created = json.data.competitor as TrackedCompetitor;
      selectCompetitor(created.id);
      setMessage({ ok: true, text: `Tracking ${created.domain} — run an analysis to collect evidence.` });
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'Failed to track competitor' });
    } finally {
      setAdding(false);
    }
  };

  const removeCompetitor = async (id: string) => {
    if (!confirm('Stop tracking this competitor? Stored evidence will be deleted.')) return;
    try {
      const res = await fetch(`/api/growth/competitors/${id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Delete failed');
      if (selectedId === id) {
        setSelectedId(null);
        setInsights([]);
        setPlan(null);
      }
      await loadCompetitors();
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'Delete failed' });
    }
  };

  const toggleEnabled = async (c: TrackedCompetitor) => {
    try {
      const res = await fetch(`/api/growth/competitors/${c.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !c.enabled }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Update failed');
      await loadCompetitors();
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'Update failed' });
    }
  };

  const runAnalyze = async (id: string, keywords?: string[]) => {
    setAnalyzing(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/growth/competitors/${id}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(keywords ? { keywords } : {}),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Analysis failed');
      const d = json.data as { keywords: number; insightsUpserted: number; stats: { errors: string[] } };
      setMessage({
        ok: true,
        text: `Analyzed ${d.keywords} keyword${d.keywords === 1 ? '' : 's'} — ${d.insightsUpserted} evidence rows stored.${d.stats.errors.length ? ` ${d.stats.errors.length} fetch note${d.stats.errors.length === 1 ? '' : 's'} (see insights).` : ''}`,
      });
      await Promise.all([loadCompetitors(), loadInsights(id)]);
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'Analysis failed' });
    } finally {
      setAnalyzing(false);
    }
  };

  const buildPlan = async (id: string, keyword?: string, refresh = false) => {
    setPlanLoading(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/growth/competitors/${id}/counterattack`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyword: keyword || undefined, refresh }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Plan failed');
      setPlan(json.data as CounterattackPlan);
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : 'Plan failed' });
    } finally {
      setPlanLoading(false);
    }
  };

  const runAction = async (a: PlanAction) => {
    setExecResult((r) => ({ ...r, [a.kind]: '' }));
    try {
      if (a.executeAction && a.articleId) {
        setExecBusy(a.kind);
        const res = await fetch('/api/growth/opportunities/execute', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            opportunityId: `counterattack:${selected?.domain ?? 'competitor'}:${a.kind}`.slice(0, 160),
            articleId: a.articleId,
            action: a.executeAction,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json?.error || 'Action failed');
        const data = json.data as { suggestions?: string[]; applied?: boolean; excerpt?: string };
        setExecResult((r) => ({
          ...r,
          [a.kind]: data.suggestions?.length
            ? `Suggestions: ${data.suggestions.join(' | ')}`
            : data.applied
              ? 'Applied — check the editor.'
              : 'Done — review the result.',
        }));
        return;
      }
      if (a.tab === 'editor' && a.articleId) {
        openEditor(a.articleId);
        return;
      }
      if (a.tab) {
        try {
          if (a.storage) sessionStorage.setItem(a.storage.key, a.storage.value);
        } catch { /* noop */ }
        setDashboardTab(a.tab);
      }
    } catch (err) {
      setExecResult((r) => ({ ...r, [a.kind]: err instanceof Error ? err.message : 'Action failed' }));
    } finally {
      setExecBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader
        kicker="Discover · 02 Analyze"
        title="Know their weakness. Take the gap."
        description="Competitor → strength → weakness → gap → opportunity → BlogPilot response."
      />
      <IntelligenceLoopBreadCrumb activeStep="decide" />

      {message && (
        <div className={cn(
          'flex items-center gap-2 rounded-xl border px-4 py-3 text-sm',
          message.ok ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300' : 'border-red-500/20 bg-red-500/10 text-red-300',
        )}>
          {message.ok ? <CheckCircle2 className="size-4 shrink-0" /> : null}
          {message.text}
        </div>
      )}

      {!selected ? (
        <>
          <Card><CardContent className="flex gap-2 p-4">
            <Input
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="competitor.com — track a new rival"
              onKeyDown={(e) => { if (e.key === 'Enter') addCompetitor(); }}
            />
            <Button size="sm" disabled={adding || domain.trim().length < 3} onClick={addCompetitor}>
              {adding ? <Loader2 className="size-4 animate-spin" /> : <><Plus className="mr-1 size-4" /> Track</>}
            </Button>
          </CardContent></Card>

          {listLoading ? (
            <div className="space-y-3">{[0, 1].map((i) => <div key={i} className="h-20 animate-pulse rounded-2xl border border-border bg-card/40" />)}</div>
          ) : competitors.length === 0 ? (
            <Card><CardContent className="p-8 text-center">
              <p className="font-medium">No competitors tracked yet</p>
              <p className="mt-1 text-sm text-muted-foreground">Add a rival domain to start collecting evidence-backed gaps.</p>
            </CardContent></Card>
          ) : (
            <div className="space-y-3">
              {competitors.map((c) => (
                <Card key={c.id} className={cn('transition-colors hover:border-foreground/20', !c.enabled && 'opacity-60')}>
                  <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                    <button onClick={() => selectCompetitor(c.id)} className="min-w-0 flex-1 text-left">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold">{c.name || c.domain}</span>
                        {c.name && <span className="text-xs text-muted-foreground">{c.domain}</span>}
                        {!c.enabled && <Badge variant="outline" className="text-[10px]">paused</Badge>}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-2">
                        <FreshnessBadge at={c.lastAnalyzedAt} />
                        <span className="text-[11px] text-muted-foreground">{c.insightCount} keyword{c.insightCount === 1 ? '' : 's'} tracked</span>
                        {c.lastAnalysisStatus === 'error' && (
                          <span className="text-[11px] text-red-400" title={c.lastAnalysisError ?? ''}>last analysis failed</span>
                        )}
                      </span>
                    </button>
                    <div className="flex shrink-0 gap-2">
                      <Button size="sm" variant="outline" onClick={() => selectCompetitor(c.id)}>Open</Button>
                      <Button size="sm" variant="ghost" onClick={() => toggleEnabled(c)} title={c.enabled ? 'Pause' : 'Resume'}>
                        <Pause className="size-4" />
                      </Button>
                      <Button size="sm" variant="ghost" className="text-red-400" onClick={() => removeCompetitor(c.id)}>
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => { setSelectedId(null); setPlan(null); setInsights([]); }}>
              <ArrowLeft className="mr-1 size-4" /> All competitors
            </Button>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-lg font-bold">{selected.name || selected.domain}</h2>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted-foreground">{selected.domain}</span>
                <FreshnessBadge at={selected.lastAnalyzedAt} />
              </div>
            </div>
            <Button size="sm" disabled={analyzing} onClick={() => runAnalyze(selected.id)}>
              {analyzing ? <Loader2 className="mr-1 size-4 animate-spin" /> : <RefreshCw className="mr-1 size-4" />}
              Analyze
            </Button>
          </div>

          <Card>
            <CardContent className="p-4">
              <p className="mb-2 text-sm font-semibold">Keywords & evidence ({insights.length})</p>
              {insightsLoading ? (
                <div className="h-24 animate-pulse rounded-xl bg-muted/40" />
              ) : insights.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No evidence yet — run an analysis to pull SERP positions and page structure.
                  {selected.lastAnalysisError ? ` Last error: ${selected.lastAnalysisError}` : ''}
                </p>
              ) : (
                <div className="space-y-2">
                  {insights.map((ins) => (
                    <div key={ins.id} className="flex flex-col gap-2 rounded-xl border border-border/60 p-3 sm:flex-row sm:items-center">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 text-xs font-medium">
                          <span className="truncate">“{ins.keyword}”</span>
                          <Badge variant="secondary" className="tabular-nums">
                            {ins.position !== null ? `#${ins.position}` : 'absent'}
                            {ins.userPosition !== null && ins.userPosition !== undefined ? ` · you #${Number(ins.userPosition).toFixed(0)}` : ' · you unranked'}
                          </Badge>
                          {ins.movement !== null && ins.movement !== 0 && (
                            <Badge variant="outline" className={cn('text-[10px] tabular-nums', ins.movement > 0 ? 'border-red-500/30 text-red-400' : 'border-emerald-500/30 text-emerald-400')}>
                              rival {ins.movement > 0 ? `+${ins.movement}` : ins.movement}
                            </Badge>
                          )}
                          {ins.stale && <Badge variant="outline" className="border-amber-500/30 text-[10px] text-amber-400">possibly stale</Badge>}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                          {ins.title || ins.competitorUrl || 'no page fetched'} · {ins.source}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <Button size="sm" variant="outline" onClick={() => { setPlanKeyword(ins.keyword); buildPlan(selected.id, ins.keyword); }}>
                          Beat this page
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 p-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <p className="text-sm font-semibold">Counterattack plan</p>
                <div className="flex flex-1 gap-2 sm:justify-end">
                  <Input
                    value={planKeyword}
                    onChange={(e) => setPlanKeyword(e.target.value)}
                    placeholder="Optional keyword focus"
                    className="sm:max-w-56"
                  />
                  <Button size="sm" disabled={planLoading} onClick={() => buildPlan(selected.id, planKeyword.trim() || undefined)}>
                    {planLoading ? <Loader2 className="mr-1 size-4 animate-spin" /> : null} Build plan
                  </Button>
                  <Button size="sm" variant="outline" disabled={planLoading} onClick={() => buildPlan(selected.id, planKeyword.trim() || undefined, true)}>
                    Refresh evidence
                  </Button>
                </div>
              </div>

              {planLoading && <div className="h-32 animate-pulse rounded-xl bg-muted/40" />}

              {plan && (
                <div className="space-y-3">
                  <div className="rounded-xl border border-foreground/15 bg-muted/20 p-4">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-bold">
                      {plan.headline}
                      {plan.aiPowered
                        ? <Badge variant="secondary" className="text-[10px]">AI-narrated</Badge>
                        : <Badge variant="outline" className="text-[10px]">deterministic</Badge>}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{plan.summary}</p>
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      {plan.opportunities.created} new · {plan.opportunities.updated} updated · {plan.opportunities.reactivated} reactivated opportunities in your queue.
                    </p>
                  </div>

                  {plan.gaps.map((g, i) => (
                    <div key={`${g.type}-${i}`} className="rounded-xl border border-border/60 p-4">
                      <p className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                        {g.title}
                        <Badge variant="secondary" className="text-[10px]">impact {g.impact}</Badge>
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">{g.explanation}</p>
                      {g.aiExplanation && <p className="mt-1 text-xs italic text-muted-foreground">{g.aiExplanation}</p>}
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" onClick={() => setDrawerGap(g)}>
                          <Eye className="mr-1 size-3.5" /> Evidence
                        </Button>
                        {plan.actions.filter((a) => a.reason === g.explanation).slice(0, 3).map((a) => (
                          <Button key={a.kind} size="sm" variant={a.executable ? 'default' : 'ghost'} disabled={execBusy === a.kind} onClick={() => runAction(a)}>
                            {execBusy === a.kind ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : a.executable ? <Play className="mr-1 size-3.5" /> : null}
                            {a.label}
                          </Button>
                        ))}
                      </div>
                      {plan.actions.filter((a) => a.reason === g.explanation).slice(0, 3).map((a) => (
                        execResult[a.kind] ? <p key={a.kind} className="mt-1 text-[11px] text-muted-foreground">{execResult[a.kind]}</p> : null
                      ))}
                    </div>
                  ))}

                  {plan.actions.length > 0 && (
                    <div className="rounded-xl border border-border/60 p-4">
                      <p className="mb-2 text-xs font-semibold">All actions ({plan.actions.length})</p>
                      <div className="space-y-1.5">
                        {plan.actions.map((a) => (
                          <div key={a.kind}>
                            <div className="flex flex-col gap-1 sm:flex-row sm:items-center">
                              <p className="min-w-0 flex-1 text-xs">
                                <span className="font-medium">{a.label}</span>
                                {!a.executable && <Badge variant="outline" className="ml-2 text-[9px]">manual</Badge>}
                                <span className="ml-2 text-[10px] text-muted-foreground">effort: {a.effort}</span>
                              </p>
                              {a.executable && (
                                <Button size="sm" variant="outline" disabled={execBusy === a.kind} onClick={() => runAction(a)}>
                                  {execBusy === a.kind ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : <Play className="mr-1 size-3.5" />}
                                  Execute
                                </Button>
                              )}
                            </div>
                            {execResult[a.kind] && <p className="mt-0.5 text-[11px] text-muted-foreground">{execResult[a.kind]}</p>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {plan.honestLimits.length > 0 && (
                    <ul className="space-y-1">
                      {plan.honestLimits.map((l, i) => <li key={i} className="text-[11px] text-muted-foreground">Note: {l}</li>)}
                    </ul>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <Sheet open={drawerGap !== null} onOpenChange={(o) => { if (!o) setDrawerGap(null); }}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {drawerGap && (
            <>
              <SheetHeader>
                <SheetTitle className="text-left text-sm leading-snug">{drawerGap.title}</SheetTitle>
              </SheetHeader>
              <div className="mt-4 space-y-4 text-xs">
                <div>
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Gap</p>
                  <p className="text-muted-foreground">{drawerGap.type.replace(/_/g, ' ')} · impact {drawerGap.impact} · {drawerGap.actionType}</p>
                </div>
                <div>
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Evidence</p>
                  <ul className="space-y-1">
                    {Object.entries(drawerGap.evidence).map(([k, v]) => (
                      <li key={k} className="flex justify-between gap-3">
                        <span className="text-muted-foreground">{k}</span>
                        <span className="break-all text-right font-medium tabular-nums">{v === null || v === undefined ? '—' : String(v).slice(0, 120)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Opportunity</p>
                  <p className="text-muted-foreground">{drawerGap.explanation}</p>
                  {drawerGap.aiExplanation && <p className="mt-1 italic text-muted-foreground">{drawerGap.aiExplanation}</p>}
                  {drawerGap.aiWhatToCheck.length > 0 && (
                    <ul className="mt-1 space-y-0.5">
                      {drawerGap.aiWhatToCheck.map((w, i) => <li key={i} className="text-muted-foreground">• Verify: {w}</li>)}
                    </ul>
                  )}
                </div>
                <div>
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Data freshness</p>
                  <p className="text-muted-foreground">
                    {typeof drawerGap.evidence['capturedAt'] === 'string' ? `Observed ${drawerGap.evidence['capturedAt']}` : 'Observation date unavailable'}
                    {drawerGap.evidence['stale'] === 'yes' ? ' — possibly stale, re-run analysis before acting.' : ''}
                    {' · '}Source: {String(drawerGap.evidence['source'] ?? 'SERP provider + GSC')}
                  </p>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
