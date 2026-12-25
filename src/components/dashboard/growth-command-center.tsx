'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowRight, MousePointerClick, Globe, CheckCircle2, Plus, KeyRound, Banknote, Megaphone, Eye, Goal, Sparkles, RefreshCw, Bot } from 'lucide-react';
import { useAppStore } from '@/lib/store';
import type { PersistedOpportunity } from '@/lib/growth/opportunity-store';
import { primaryActionFor } from './opportunity-primary-action';
import { OpportunityCard } from './opportunity-card';
import { EmptyState, InlineError, ListSkeleton, StatSkeleton, SectionCard, IntelligenceLoopBreadCrumb, Sparkline } from './dashboard-primitives';
import { useTimeGreeting, useTodayFormatted } from '@/hooks/use-hydration-safe-time';

const AQUA_VISUAL_DEMO = process.env.NEXT_PUBLIC_AQUA_VISUAL_DEMO === 'true'

interface PlanItem {
  opportunityId: string;
  title: string;
  category: string;
  priority: string;
  impact: number;
  effort: string;
  explanation: string;
  actionLabel: string;
  actionType: string;
  targetKind: string | null;
  targetId: string | null;
}

interface Metrics {
  clicks28d: { value: number | null; trust: string };
  clicksSeries: Array<{ date: string; clicks: number }>;
  keywords: { value: number | null; trust: string };
  verifiedRevenue30d: { cents: number | null; currency: string | null; trust: string };
  affiliateClicks30d: { value: number; trust: string };
  aiReadiness: { value: number | null; articles: number; trust: string };
  observedAiClicks: { value: number; trust: string };
  openOpportunities: { value: number; high: number; trust: string };
}

interface CommandData {
  metrics: Metrics;
  plan: PlanItem[];
  freshness: {
    gscLastSyncAt: string | null;
    opportunitiesSeenAt: string | null;
    hasGsc: boolean;
    siteCount: number;
  };
}

interface ActivationStep { id: string; label: string; done: boolean; at: string | null }

function fmtMoney(cents: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(0)} ${currency}`;
  }
}

function ageLabel(iso: string | null): string {
  if (!iso) return 'never';
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

const CATEGORY_TAB: Record<string, 'opportunities' | 'revenue' | 'ai-visibility' | 'competitors' | 'decay' | 'monetization'> = {
  seo: 'opportunities',
  content: 'opportunities',
  technical: 'opportunities',
  recovery: 'decay',
  monetization: 'monetization',
  competitor: 'competitors',
  'ai-visibility': 'ai-visibility',
};

export function GrowthCommandCenter() {
  const navigateDeep = useAppStore((s) => s.navigateDeep);
  const setDashboardTab = useAppStore((s) => s.setDashboardTab);
  const openEditor = useAppStore((s) => s.openEditor);
  const user = useAppStore((s) => s.user);
  const siteScope = useAppStore((s) => s.siteScope);
  const setSiteScope = useAppStore((s) => s.setSiteScope);
  const [items, setItems] = useState<PersistedOpportunity[]>([]);
  const [totalActive, setTotalActive] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<CommandData | null>(null);
  const [steps, setSteps] = useState<ActivationStep[] | null>(null);
  const [nextStep, setNextStep] = useState<ActivationStep | null>(null);
  // Hydration-safe dateline: deterministic on server + first paint, real
  // clock values after mount (no impure render-body reads).
  const greetingText = useTimeGreeting('Welcome');
  const todayLine = useTodayFormatted('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toolSeed, setToolSeed] = useState<{ tool: string; summary: string; tab: string } | null>(null);
  const [overview, setOverview] = useState<{
    sites: Array<{ id: string; name: string; url: string; attentionCount: number; openOpportunities: number; highPriority: number; areas: Record<string, { state: string; detail: string }> }>;
    totals: { sites: number; healthy: number; needingAttention: number };
  } | null>(null);
  const [activity, setActivity] = useState<Array<{ id: string; agent: string; action: string; targetLabel: string | null; status: string; createdAt: string }> | null>(null);
  const [pendingApprovals, setPendingApprovals] = useState(0);
  const autoRefreshed = useRef(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const scope = useAppStore.getState().siteScope;
      const siteQuery = scope !== 'all' ? `&siteId=${encodeURIComponent(scope)}` : '';
      const commandUrl = `/api/growth/command${scope !== 'all' ? `?siteId=${encodeURIComponent(scope)}` : ''}`;
      const [oRes, cRes] = await Promise.all([
        fetch(`/api/growth/opportunities?status=active&sort=priority&limit=8${siteQuery}`, { signal }),
        fetch(commandUrl, { signal }),
      ]);
      const oJson = await oRes.json();
      if (!oRes.ok || !oJson.ok) throw new Error(oJson.error || 'Failed to load opportunities');
      setItems(oJson.data.items as PersistedOpportunity[]);
      setTotalActive(typeof oJson.data.total === 'number' ? (oJson.data.total as number) : (oJson.data.items as unknown[]).length);
      if (cRes.ok) {
        const cJson = await cRes.json();
        if (cJson?.ok) setData(cJson.data as CommandData);
      }
      try {
        const raw = localStorage.getItem('bp_tool_seed');
        if (raw) {
          const seed = JSON.parse(raw) as { tool?: string; summary?: string; tab?: string };
          if (seed?.tool && seed?.summary) {
            setToolSeed({ tool: seed.tool, summary: seed.summary, tab: seed.tab ?? 'opportunities' });
          }
        }
      } catch { /* corrupted seed — ignore */ }
      return { empty: (oJson.data.items as unknown[]).length === 0, stale: oJson.data.stale === true };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return undefined;
      setError(err instanceof Error ? err.message : 'Failed to load');
      return undefined;
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSupporting = useCallback(async (signal?: AbortSignal) => {
    try {
      const scope = useAppStore.getState().siteScope;
      const ref = (() => { try { return localStorage.getItem('bp_ref') ?? ''; } catch { return ''; } })();
      const [activationRes, overviewRes] = await Promise.all([
        fetch(`/api/growth/activation${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`, { signal }),
        scope === 'all' ? fetch('/api/sites/overview', { signal }) : Promise.resolve(null),
      ]);

      if (activationRes.ok) {
        const json = await activationRes.json();
        if (json?.ok) {
          setSteps(json.data.steps as ActivationStep[]);
          setNextStep(json.data.next as ActivationStep | null);
        }
      }

      if (overviewRes) {
        try {
          const json = await overviewRes.json();
          if (overviewRes.ok && json?.ok) setOverview(json.data);
        } catch { /* overview is additive */ }
      } else {
        setOverview(null);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      // Supporting intelligence must never block the critical dashboard.
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      await fetch('/api/growth/opportunities/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
    } catch { /* load below surfaces errors */ }
    await load();
  }, [load]);

  useEffect(() => {
    if (AQUA_VISUAL_DEMO) {
      setItems([]);
      setTotalActive(0);
      setError(null);
      setLoading(false);
      setSteps(null);
      setNextStep(null);
      setOverview(null);
      setActivity([]);
      setPendingApprovals(0);
      setData({
        metrics: {
          clicks28d: { value: 12480, trust: 'Sample data' },
          clicksSeries: [
            { date: 'Mon', clicks: 1480 },
            { date: 'Tue', clicks: 1610 },
            { date: 'Wed', clicks: 1540 },
            { date: 'Thu', clicks: 1830 },
            { date: 'Fri', clicks: 1760 },
            { date: 'Sat', clicks: 2010 },
            { date: 'Sun', clicks: 2250 },
          ],
          keywords: { value: 286, trust: 'Sample data' },
          verifiedRevenue30d: { cents: 1927056, currency: 'USD', trust: 'Sample data' },
          affiliateClicks30d: { value: 431, trust: 'Sample data' },
          aiReadiness: { value: 78, articles: 12, trust: 'Sample data' },
          observedAiClicks: { value: 236, trust: 'Sample data' },
          openOpportunities: { value: 0, high: 0, trust: 'Preview only' },
        },
        plan: [],
        freshness: {
          gscLastSyncAt: null,
          opportunitiesSeenAt: null,
          hasGsc: false,
          siteCount: 1,
        },
      });
      return;
    }

    const c = new AbortController();
    let deferredTimer: number | undefined;

    load(c.signal).then((res) => {
      if (res && res.empty && res.stale && !autoRefreshed.current) {
        autoRefreshed.current = true;
        refresh();
      }

      // Secondary intelligence waits until the critical dashboard has painted.
      deferredTimer = window.setTimeout(() => {
        loadSupporting(c.signal);
        fetch('/api/activity?status=all&limit=5', { signal: c.signal })
          .then((r) => (r.ok ? r.json() : null))
          .then((j) => {
            if (j?.ok && Array.isArray(j.data?.activities)) {
              setActivity(j.data.activities);
              setPendingApprovals(typeof j.data?.pendingCount === 'number' ? j.data.pendingCount : 0);
            }
          })
          .catch(() => { /* activity is additive — never blocks the center */ });
      }, 180);
    });

    return () => {
      if (deferredTimer !== undefined) window.clearTimeout(deferredTimer);
      c.abort();
    };
  }, [load, loadSupporting, refresh]);

  const scopeLoaded = useRef(siteScope);
  useEffect(() => {
    if (AQUA_VISUAL_DEMO) return
    if (scopeLoaded.current !== siteScope) {
      scopeLoaded.current = siteScope;
      autoRefreshed.current = false;
      const c = new AbortController();
      load(c.signal);
      loadSupporting(c.signal);
      return () => c.abort();
    }
  }, [siteScope, load, loadSupporting]);

  const go = (o: PersistedOpportunity) => {
    const action = primaryActionFor(o);
    if (action.kind === 'open-editor') {
      openEditor(action.articleId);
      return;
    }
    if (action.kind === 'route') {
      try {
        if (action.sessionKey) sessionStorage.setItem(action.sessionKey, action.sessionValue ?? '');
        else if (o.actionType === 'add-affiliate' && o.targetId) sessionStorage.setItem('monetizeArticle', o.targetId);
      } catch { /* noop */ }
      if (action.tab === 'opportunities') {
        navigateDeep({ tab: 'opportunities', opportunity: o.id });
        return;
      }
      if ((action.tab === 'monetization' || action.tab === 'ai-visibility' || action.tab === 'decay') && o.targetKind === 'article' && o.targetId) {
        navigateDeep({ tab: action.tab, article: o.targetId });
        return;
      }
      if (action.tab === 'competitors') {
        const domain = typeof o.supportingData['competitor'] === 'string' ? o.supportingData['competitor'] : undefined;
        navigateDeep(domain ? { tab: 'competitors', competitor: domain } : { tab: 'competitors' });
        return;
      }
      setDashboardTab(action.tab);
      return;
    }
    navigateDeep({ tab: 'opportunities', opportunity: o.id });
  };

  const mutate = async (o: PersistedOpportunity, body: Record<string, string>) => {
    const prev = items;
    setItems((cur) => cur.filter((i) => i.id !== o.id));
    setBusyId(o.id);
    try {
      const res = await fetch(`/api/growth/opportunities/${o.id}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Action failed');
      setTotalActive((t) => Math.max(0, t - 1));
    } catch {
      setItems(prev);
    } finally {
      setBusyId(null);
    }
  };

  const firstName = user?.name?.split(' ')[0];
  const m = data?.metrics;
  const showOnboarding = steps !== null && steps.some((s) => !s.done);

  const grouped = (() => {
    const map = new Map<string, PersistedOpportunity[]>();
    for (const o of items) {
      const list = map.get(o.category) ?? [];
      list.push(o);
      map.set(o.category, list);
    }
    return [...map.entries()];
  })();

  return (
    <div className="bp-command-center">
      <header className="bp-cc-header">
        <div className="min-w-0">
          <div className="bp-cc-eyebrow">
            <span className="bp-cc-live-dot" aria-hidden />
            Growth command · {greetingText}{firstName ? `, ${firstName}` : ''}
            <span className="bp-cc-date">{todayLine}</span>
            {AQUA_VISUAL_DEMO && <span className="bp-cc-date">Visual preview · sample data</span>}
          </div>
          <div className="mt-3 flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
            <div className="min-w-0 max-w-3xl">
              <h1 className="bp-cc-title">What should move growth forward today?</h1>
              <p className="bp-cc-subtitle">
                {loading ? 'Reading your live growth signals…' : totalActive > 0
                  ? `${totalActive} active opportunities ranked by impact, confidence, and effort.`
                  : 'Your workspace is clear. Use the next action to seed new intelligence.'}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button size="sm" className="btn-brand rounded-xl" onClick={() => setDashboardTab('generate-article')}>
                <Plus className="mr-1.5 size-3.5" aria-hidden /> New article
              </Button>
              {pendingApprovals > 0 && (
                <Button size="sm" variant="outline" className="rounded-xl" onClick={() => setDashboardTab('autopilot')}>
                  <Bot className="mr-1.5 size-3.5" aria-hidden /> Review {pendingApprovals}
                </Button>
              )}
              <Button size="sm" variant="ghost" className="rounded-xl" onClick={() => setDashboardTab('opportunities')}>
                Queue <ArrowRight className="ml-1 size-3.5" aria-hidden />
              </Button>
            </div>
          </div>
        </div>
      </header>

      {loading ? (
        <div className="bp-cc-loading">
          <div className="bp-cc-loading-main" />
          <div className="bp-cc-loading-side" />
        </div>
      ) : error ? (
        <InlineError message={error} onRetry={() => load()} />
      ) : (
        <>
          {toolSeed && (
            <section className="bp-cc-resume">
              <div className="min-w-0">
                <span className="bp-cc-mini-label">Continue where you left off</span>
                <p className="mt-1 text-sm text-foreground">{toolSeed.summary}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button size="sm" onClick={() => {
                  try { localStorage.removeItem('bp_tool_seed'); } catch {}
                  setToolSeed(null);
                  setDashboardTab(toolSeed.tab as 'opportunities');
                }}>
                  Open <ArrowRight className="ml-1 size-3.5" aria-hidden />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => {
                  try { localStorage.removeItem('bp_tool_seed'); } catch {}
                  setToolSeed(null);
                }}>Dismiss</Button>
              </div>
            </section>
          )}

          <div className="bp-cc-grid">
            <main className="bp-cc-main">
              {!data?.plan?.length ? (
                <section className="bp-cc-clear-state">
                  <div className="bp-cc-clear-icon"><CheckCircle2 className="size-7" /></div>
                  <span className="bp-cc-mini-label">System status</span>
                  <h2>Nothing urgent is waiting.</h2>
                  <p>Connect a site or generate your next article and BlogPilot will begin ranking the next best moves.</p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    <Button onClick={() => setDashboardTab((data?.freshness.siteCount ?? 0) === 0 ? 'connected-sites' : 'generate-article')}>
                      {(data?.freshness.siteCount ?? 0) === 0 ? 'Connect your website' : 'Generate article'}
                      <ArrowRight className="ml-1.5 size-4" />
                    </Button>
                    <Button variant="outline" onClick={() => setDashboardTab('opportunities')}>Open opportunities</Button>
                  </div>
                </section>
              ) : (
                <section className="bp-cc-next">
                  <div className="bp-cc-next-meta">
                    <div>
                      <span className="bp-cc-mini-label">Next best move</span>
                      <span className="bp-cc-next-index">01 / {data.plan.length}</span>
                    </div>
                    <div className="bp-cc-next-signals">
                      <span>{data.plan[0].priority} impact</span>
                      <span>{data.plan[0].effort} effort</span>
                    </div>
                  </div>
                  <div className="bp-cc-next-body">
                    <div className="min-w-0">
                      <button
                        className="bp-cc-next-title"
                        onClick={() => navigateDeep({ tab: 'opportunities', opportunity: data.plan[0].opportunityId })}
                      >
                        {data.plan[0].title}
                      </button>
                      <p className="bp-cc-next-copy">{data.plan[0].explanation}</p>
                    </div>
                    <Button
                      size="lg"
                      className="shrink-0 rounded-xl btn-brand"
                      onClick={() => navigateDeep({
                        tab: CATEGORY_TAB[data.plan[0].category] ?? 'opportunities',
                        ...(data.plan[0].targetKind === 'article' && data.plan[0].targetId ? { article: data.plan[0].targetId } : {}),
                      })}
                    >
                      {data.plan[0].actionLabel} <ArrowRight className="ml-1.5 size-4" aria-hidden />
                    </Button>
                  </div>
                </section>
              )}

              {showOnboarding && steps && (
                <section className="bp-cc-onboarding">
                  <div className="bp-cc-section-head">
                    <div>
                      <span className="bp-cc-mini-label">Activation</span>
                      <h2>Get to your first win</h2>
                    </div>
                    <span className="bp-cc-progress-count">{steps.filter((s) => s.done).length}/{steps.length}</span>
                  </div>
                  <div className="bp-cc-progress"><span style={{ width: `${Math.round((steps.filter((s) => s.done).length / Math.max(1, steps.length)) * 100)}%` }} /></div>
                  <div className="bp-cc-onboarding-steps">
                    {steps.map((s, i) => (
                      <div key={s.id} className={s.done ? 'bp-cc-step is-done' : 'bp-cc-step'}>
                        <span className="bp-cc-step-no">{String(i + 1).padStart(2, '0')}</span>
                        <CheckCircle2 className="size-4" />
                        <span>{s.label}</span>
                      </div>
                    ))}
                  </div>
                  {nextStep && <div className="mt-4"><NextStepButton stepId={nextStep.id} /></div>}
                </section>
              )}

              <section className="bp-cc-signal-strip">
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
                  <div className="min-w-0">
                    <span className="bp-cc-mini-label">Intelligence loop</span>
                    <p className="mt-1 text-xs text-muted-foreground">Data → decision → action → return</p>
                  </div>
                  <Button size="sm" variant="ghost" className="shrink-0 rounded-md" onClick={() => refresh()} disabled={loading || AQUA_VISUAL_DEMO}>
                    <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden />
                    <span className="hidden sm:inline ml-1">Refresh</span>
                  </Button>
                </div>
                <div className="mt-3 min-w-0 overflow-x-auto pb-1">
                  <IntelligenceLoopBreadCrumb activeStep="measure" />
                </div>
              </section>

              {m && (
                <section className="bp-cc-metrics" aria-label="Key figures">
                  <button onClick={() => setDashboardTab('analytics')} className="bp-cc-metric">
                    <span className="bp-cc-metric-top"><MousePointerClick className="size-4" /><ArrowRight className="size-3.5" /></span>
                    <strong>{m.clicks28d.value === null ? '—' : m.clicks28d.value.toLocaleString()}</strong>
                    <span>Clicks · 28d</span><small>{m.clicks28d.trust}</small>
                    {m.clicksSeries && m.clicksSeries.length > 1 ? (
                      <Sparkline
                        values={m.clicksSeries.map((p) => p.clicks)}
                        width={120}
                        height={26}
                        stroke="#1D4B37"
                        fill
                        className="mt-2.5 w-full"
                      />
                    ) : null}
                  </button>
                  <button onClick={() => setDashboardTab('keywords')} className="bp-cc-metric">
                    <span className="bp-cc-metric-top"><KeyRound className="size-4" /><ArrowRight className="size-3.5" /></span>
                    <strong>{m.keywords.value === null ? '—' : m.keywords.value.toLocaleString()}</strong>
                    <span>Keywords</span><small>{m.keywords.trust}</small>
                  </button>
                  <button onClick={() => setDashboardTab('revenue')} className="bp-cc-metric bp-cc-metric-featured">
                    <span className="bp-cc-metric-top"><Banknote className="size-4" /><ArrowRight className="size-3.5" /></span>
                    <strong>{m.verifiedRevenue30d.cents === null || !m.verifiedRevenue30d.currency ? '—' : fmtMoney(m.verifiedRevenue30d.cents, m.verifiedRevenue30d.currency)}</strong>
                    <span>Verified revenue · 30d</span><small>{m.verifiedRevenue30d.trust}</small>
                  </button>
                  <button onClick={() => setDashboardTab('affiliate-campaigns')} className="bp-cc-metric">
                    <span className="bp-cc-metric-top"><Megaphone className="size-4" /><ArrowRight className="size-3.5" /></span>
                    <strong>{m.affiliateClicks30d.value.toLocaleString()}</strong>
                    <span>Affiliate clicks · 30d</span><small>{m.affiliateClicks30d.trust}</small>
                  </button>
                  <button onClick={() => setDashboardTab('ai-visibility')} className="bp-cc-metric">
                    <span className="bp-cc-metric-top"><Eye className="size-4" /><ArrowRight className="size-3.5" /></span>
                    <strong>{m.aiReadiness.value === null ? '—' : `${m.aiReadiness.value}/100`}</strong>
                    <span>AI readiness</span><small>{m.aiReadiness.articles} articles · {m.aiReadiness.trust}</small>
                  </button>
                  <button onClick={() => setDashboardTab('opportunities')} className="bp-cc-metric">
                    <span className="bp-cc-metric-top"><Goal className="size-4" /><ArrowRight className="size-3.5" /></span>
                    <strong>{m.openOpportunities.value}</strong>
                    <span>Open opportunities</span><small>{m.openOpportunities.high} high priority · {m.openOpportunities.trust}</small>
                  </button>
                </section>
              )}

              {data && data.plan.length > 0 && (
                <section className="bp-cc-plan">
                  <div className="bp-cc-section-head">
                    <div>
                      <span className="bp-cc-mini-label">Decision queue</span>
                      <h2>Today's growth sequence</h2>
                    </div>
                    <button className="bp-cc-link" onClick={() => setDashboardTab('opportunities')}>View all <ArrowRight className="size-3.5" /></button>
                  </div>
                  <ol className="bp-cc-plan-list">
                    {data.plan.map((p, i) => (
                      <li key={p.opportunityId} className="bp-cc-plan-row">
                        <span className="bp-cc-plan-no">{String(i + 1).padStart(2, '0')}</span>
                        <button
                          className="min-w-0 flex-1 text-left"
                          onClick={() => navigateDeep({ tab: 'opportunities', opportunity: p.opportunityId })}
                        >
                          <strong>{p.title}</strong>
                          <span>{p.category.replace('-', ' ')} · {p.priority} impact · {p.effort} effort</span>
                        </button>
                        <Button size="sm" variant="ghost" className="shrink-0 rounded-lg" onClick={() => navigateDeep({
                          tab: CATEGORY_TAB[p.category] ?? 'opportunities',
                          ...(p.targetKind === 'article' && p.targetId ? { article: p.targetId } : {}),
                        })}>
                          {p.actionLabel}<ArrowRight className="ml-1 size-3.5" />
                        </Button>
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              <section className="bp-cc-opportunities">
                <div className="bp-cc-section-head">
                  <div>
                    <span className="bp-cc-mini-label">Live opportunity feed</span>
                    <h2>Where BlogPilot wants your attention</h2>
                  </div>
                  <span className="bp-cc-count">{totalActive} open</span>
                </div>
                {items.length === 0 ? (
                  <div className="bp-cc-empty-feed">
                    <MousePointerClick className="size-5" />
                    <p>No ranked opportunities right now. New signals will appear as your site data changes.</p>
                  </div>
                ) : (
                  <>
                    {grouped.map(([cat, list]) => (
                      <section key={cat} className="bp-cc-opportunity-group" aria-label={`${cat} opportunities`}>
                        <div className="bp-cc-group-label">{cat.replace('-', ' ')} · {list.length}</div>
                        <div className="space-y-3">
                          {list.map((o, idx) => (
                            <OpportunityCard
                              key={o.id}
                              opp={{
                                id: o.id, title: o.title, category: o.category, priority: o.priority,
                                priorityScore: o.priorityScore, impact: o.impact, confidence: o.confidence,
                                effort: o.effort, explanation: o.explanation, actionLabel: o.actionLabel,
                                status: o.status, isEstimate: o.isEstimate, factors: o.factors,
                              }}
                              rank={idx + 1}
                              busy={busyId === o.id}
                              onPrimary={() => go(o)}
                              onSnooze={() => mutate(o, { action: 'snooze', snoozePreset: 'tomorrow' })}
                              onDismiss={() => mutate(o, { action: 'dismiss' })}
                            />
                          ))}
                        </div>
                      </section>
                    ))}
                    {totalActive > items.length && (
                      <Button variant="outline" size="sm" className="mt-5 w-full rounded-xl" onClick={() => setDashboardTab('opportunities')}>
                        Show all {totalActive} in the queue <ArrowRight className="ml-1 size-3.5" aria-hidden />
                      </Button>
                    )}
                  </>
                )}
              </section>
            </main>

            <aside className="bp-cc-aside">
              {data && (
                <section className="bp-cc-brief">
                  <div className="bp-cc-brief-orb"><Sparkles className="size-5" /></div>
                  <span className="bp-cc-mini-label">Intelligence brief</span>
                  <h2>{m?.openOpportunities.value ?? 0} signals need review</h2>
                  <p>
                    {data.freshness.hasGsc
                      ? `Search data synced ${ageLabel(data.freshness.gscLastSyncAt)}. `
                      : 'Search Console is not connected. '}
                    {m ? `${m.aiReadiness.value ?? 0}/100 AI readiness across ${m.aiReadiness.articles} article${m.aiReadiness.articles === 1 ? '' : 's'}. ` : ''}
                    {m ? `${m.verifiedRevenue30d.cents !== null ? 'Verified revenue is being tracked.' : 'Connect monetization to surface verified revenue.'}` : ''}
                  </p>
                  <div className="bp-cc-brief-actions">
                    <Button size="sm" variant="outline" className="rounded-lg" onClick={() => setDashboardTab('ai-visibility')}>Inspect AI visibility</Button>
                    <Button size="sm" variant="ghost" className="rounded-lg" onClick={() => setDashboardTab('analytics')}>Open analytics</Button>
                  </div>
                </section>
              )}

              {overview && overview.sites.length > 1 && siteScope === 'all' && (
                <section className="bp-cc-side-block">
                  <div className="bp-cc-section-head compact">
                    <div><span className="bp-cc-mini-label">Portfolio</span><h2>Sites</h2></div>
                    <span className="bp-cc-count">{overview.totals.healthy} healthy</span>
                  </div>
                  <div className="bp-cc-sites">
                    {[...overview.sites]
                      .sort((a, b) => b.attentionCount - a.attentionCount || b.highPriority - a.highPriority)
                      .slice(0, 5)
                      .map((s) => (
                        <button key={s.id} onClick={() => setSiteScope(s.id)} className="bp-cc-site-row">
                          <span className={s.attentionCount > 0 ? 'status-dot warning' : 'status-dot healthy'} aria-hidden />
                          <span className="min-w-0 flex-1 truncate">{s.name}</span>
                          <span className="tnum font-mono text-[10px] text-muted-foreground">{s.openOpportunities}</span>
                        </button>
                      ))}
                  </div>
                </section>
              )}

              {data && (
                <section className="bp-cc-side-block">
                  <div className="bp-cc-section-head compact">
                    <div><span className="bp-cc-mini-label">Data health</span><h2>Freshness</h2></div>
                  </div>
                  <div className="bp-cc-fresh-list">
                    <div><span>Search Console</span><strong>{data.freshness.hasGsc ? ageLabel(data.freshness.gscLastSyncAt) : 'Not connected'}</strong></div>
                    <div><span>Opportunity queue</span><strong>{ageLabel(data.freshness.opportunitiesSeenAt)}</strong></div>
                    <div><span>Sites in scope</span><strong>{data.freshness.siteCount}</strong></div>
                  </div>
                  <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
                    Scores are deterministic signals from your workspace data, not guaranteed outcomes.
                  </p>
                </section>
              )}

              {activity !== null && activity.length > 0 && (
                <section className="bp-cc-side-block">
                  <div className="bp-cc-section-head compact">
                    <div><span className="bp-cc-mini-label">Automation</span><h2>Recent activity</h2></div>
                    <button className="bp-cc-link" onClick={() => setDashboardTab('autopilot')}>
                      {pendingApprovals > 0 ? `${pendingApprovals} to review` : 'Autopilot'} <ArrowRight className="size-3.5" />
                    </button>
                  </div>
                  <ul className="bp-cc-activity">
                    {activity.map((a) => (
                      <li key={a.id}>
                        <span className={`status-dot mt-1.5 ${a.status === 'success' ? 'healthy' : a.status === 'failed' ? 'critical' : a.status === 'pending_approval' ? 'warning' : ''}`} aria-hidden />
                        <span className="min-w-0">
                          <strong>{a.targetLabel || a.action.replace(/_/g, ' ')}</strong>
                          <small>{a.agent.replace(/_/g, ' ')} · {a.status.replace(/_/g, ' ')} · {ageLabel(a.createdAt)}</small>
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  );
}

function MetricCard({ icon: Icon, label, value, trust, onClick, highlight = false }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string; trust: string; onClick: () => void; highlight?: boolean }) {
  return (
    <button
      onClick={onClick}
      className="metric-card group flex w-full flex-col gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex w-full items-center justify-between gap-2">
        <span className={`metric-icon ${highlight ? '' : 'opacity-90'}`}>
          <Icon className="size-4" aria-hidden />
        </span>
        <ArrowRight className="size-3.5 shrink-0 text-muted-foreground/40 transition-all group-hover:translate-x-0.5 group-hover:text-brand" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="metric-value block truncate text-foreground">{value}</span>
        <span className="metric-label mt-1 block truncate">{label}</span>
        <span className="metric-trust mt-0.5 block truncate">{trust}</span>
      </span>
    </button>
  );
}

function NextStepButton({ stepId }: { stepId: string }) {
  const setDashboardTab = useAppStore((s) => s.setDashboardTab);
  const map: Record<string, { label: string; tab: 'connected-sites' | 'opportunities' | 'generate-article' | 'history' | 'monetization' | 'affiliate-campaigns'; icon: typeof Globe }> = {
    site: { label: 'Connect your website', tab: 'connected-sites', icon: Globe },
    gsc: { label: 'Connect Search Console', tab: 'connected-sites', icon: Globe },
    opportunity: { label: 'Run first analysis', tab: 'opportunities', icon: MousePointerClick },
    action: { label: 'Execute your first action', tab: 'opportunities', icon: MousePointerClick },
    article: { label: 'Generate your first article', tab: 'generate-article', icon: MousePointerClick },
    publish: { label: 'Publish an article', tab: 'history', icon: MousePointerClick },
    click: { label: 'Add monetization', tab: 'monetization', icon: MousePointerClick },
    revenue: { label: 'Review affiliate campaigns', tab: 'affiliate-campaigns', icon: MousePointerClick },
  };
  const entry = map[stepId] ?? { label: 'Open opportunities', tab: 'opportunities' as const, icon: MousePointerClick };
  const Icon = entry.icon;
  return (
    <Button size="sm" onClick={() => setDashboardTab(entry.tab)}>
      <Icon className="mr-1.5 size-3.5" /> {entry.label} <ArrowRight className="ml-1 size-3.5" />
    </Button>
  );
}
