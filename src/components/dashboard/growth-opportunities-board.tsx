'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, RefreshCw, Goal } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/lib/store';
import { EmptyState, InlineError, ListSkeleton, PageHeader, IntelligenceLoopBreadCrumb } from './dashboard-primitives';
import { OpportunityCard } from './opportunity-card';
import type { PersistedOpportunity } from '@/lib/growth/opportunity-store';
import type { GrowthCategory } from '@/lib/growth/types';
import { primaryActionFor } from './opportunity-primary-action';
import { OpportunityDetailDrawer } from './opportunity-detail-drawer';

interface Counts {
  byStatus: Record<string, number>;
  byCategory: Record<string, number>;
  highImpact: number;
  newCount: number;
  inProgress: number;
  completed: number;
  snoozed: number;
}

const CATEGORY_FILTERS: Array<'all' | GrowthCategory> = ['all', 'seo', 'content', 'monetization', 'competitor', 'ai-visibility', 'technical', 'recovery'];
const STATUS_FILTERS = [
  { id: 'active', label: 'Active' },
  { id: 'NEW', label: 'New' },
  { id: 'IN_PROGRESS', label: 'In progress' },
  { id: 'SNOOZED', label: 'Snoozed' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'DISMISSED', label: 'Dismissed' },
  { id: 'all', label: 'Everything' },
] as const;
const SORTS = [
  { id: 'priority', label: 'Highest value' },
  { id: 'impact', label: 'Highest impact' },
  { id: 'newest', label: 'Newest' },
  { id: 'effort', label: 'Lowest effort' },
] as const;

export function GrowthOpportunitiesBoard() {
  const openEditor = useAppStore((s) => s.openEditor);
  const setDashboardTab = useAppStore((s) => s.setDashboardTab);
  const siteScope = useAppStore((s) => s.siteScope);
  const [items, setItems] = useState<PersistedOpportunity[]>([]);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [stale, setStale] = useState(false);
  const [category, setCategory] = useState<'all' | GrowthCategory>('all');
  const [status, setStatus] = useState<string>('active');
  const [sort, setSort] = useState<string>('priority');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selected, setSelected] = useState<PersistedOpportunity | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const autoRefreshed = useRef(false);

  const query = useCallback(() => {
    const p = new URLSearchParams({ status, sort, limit: '50', offset: '0' });
    if (category !== 'all') p.set('category', category);
    const scope = useAppStore.getState().siteScope;
    if (scope !== 'all') p.set('siteId', scope);
    return p.toString();
  }, [status, sort, category]);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/growth/opportunities?${query()}`, { signal });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Failed to load');
      setItems(json.data.items as PersistedOpportunity[]);
      setCounts(json.data.counts as Counts);
      setStale(json.data.stale as boolean);
      return json.data as { items: PersistedOpportunity[]; stale: boolean };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return undefined;
      setError(err instanceof Error ? err.message : 'Failed to load');
      return undefined;
    } finally {
      setLoading(false);
    }
  }, [query]);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    setRefreshing(true);
    setMsg(null);
    try {
      const res = await fetch('/api/growth/opportunities/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
        signal,
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Refresh failed');
      setMsg(`Refreshed — ${json.data.created} new, ${json.data.updated} updated, ${json.data.reactivated} reactivated, ${json.data.expired} expired.`);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setMsg(err instanceof Error ? err.message : 'Refresh failed');
    } finally {
      setRefreshing(false);
    }
    await load(signal);
  }, [load]);

  useEffect(() => {
    const c = new AbortController();
    // First run ever: the queue is empty AND stale → detect once automatically.
    load(c.signal).then((data) => {      if (data && data.items.length === 0 && data.stale && !autoRefreshed.current) {
        autoRefreshed.current = true;
        refresh(c.signal);
        return;
      }
      // Deep link: open the exact opportunity row (?tab=opportunities&opportunity=<id>).
      try {
        const { opportunity } = useAppStore.getState().consumeParams();
        if (opportunity && data) {
          const match = data.items.find((i) => i.id === opportunity);
          if (match) setSelected(match);
        }
      } catch { /* params unavailable — board still works */ }
    });
    return () => c.abort();
  }, [load, refresh]);

  // Site context switch: reload the queue under the new scope.
  const scopeLoaded = useRef(siteScope);
  useEffect(() => {
    if (scopeLoaded.current !== siteScope) {
      scopeLoaded.current = siteScope;
      const c = new AbortController();
      load(c.signal);
      return () => c.abort();
    }
  }, [siteScope, load]);

  const mutate = async (o: PersistedOpportunity, body: Record<string, string>) => {
    const prev = items;
    const prevSelected = selected;
    // Optimistic: drop snoozed/dismissed/completed from the active view instantly.
    if (status === 'active' && (body['action'] === 'snooze' || body['action'] === 'dismiss' || body['action'] === 'complete')) {
      setItems((cur) => cur.filter((i) => i.id !== o.id));
      if (selected?.id === o.id) setSelected(null);
    }
    setBusyId(o.id);
    try {
      const res = await fetch(`/api/growth/opportunities/${o.id}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Action failed');
      const updated = json.data.item as PersistedOpportunity;
      setItems((cur) => {
        const exists = cur.some((i) => i.id === updated.id);
        const visible = status === 'all' || status === updated.status || (status === 'active' && ['NEW', 'SEEN', 'IN_PROGRESS'].includes(updated.status));
        if (exists) return visible ? cur.map((i) => (i.id === updated.id ? updated : i)) : cur.filter((i) => i.id !== updated.id);
        return visible ? [updated, ...cur] : cur;
      });
      if (prevSelected?.id === updated.id) setSelected(updated);
      load(); // refresh counts
    } catch (err) {
      setItems(prev);
      if (prevSelected) setSelected(prevSelected);
      setMsg(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const goPrimary = async (o: PersistedOpportunity) => {
    const action = primaryActionFor(o);
    if (action.kind === 'route') {
      try {
        if (action.sessionKey) sessionStorage.setItem(action.sessionKey, action.sessionValue ?? '');
        else if (o.actionType === 'add-affiliate' && o.targetId) sessionStorage.setItem('monetizeArticle', o.targetId);
      } catch { /* noop */ }
      setDashboardTab(action.tab);
      return;
    }
    if (action.kind === 'open-editor') {
      openEditor(action.articleId);
      return;
    }
    // One-click meta generation (real apply, audited as EXECUTE).
    setBusyId(o.id);
    setMsg(null);
    try {
      const res = await fetch('/api/growth/opportunities/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ opportunityId: o.key, persistedId: o.id, articleId: action.articleId, action: 'generate-meta' }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Execution failed');
      setMsg(`Meta description applied${json.data.aiGenerated ? ' (AI-generated)' : ''}.`);
      mutate(o, { action: 'complete' });
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Execution failed');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Discover · 03 Decide"
        title="The opportunity ledger"
        description={counts ? `${counts.highImpact} high-impact · ${counts.newCount} new · ${counts.inProgress} in progress · ${counts.completed} completed — problem, evidence, action.` : 'Problem → evidence → action. Every entry works or says what\u2019s manual.'}
        action={
          <Button variant="outline" size="sm" onClick={() => refresh()} disabled={refreshing || loading} className="shrink-0 rounded-md">
            {refreshing ? <Loader2 className="mr-2 size-4 animate-spin" aria-hidden /> : <RefreshCw className="mr-2 size-4" aria-hidden />} Refresh
          </Button>
        }
      />
      <IntelligenceLoopBreadCrumb activeStep="decide" />

      {stale && !loading && (
        <button onClick={() => refresh()} className="w-full border-l-[3px] border-amber-500 pl-4 py-1 text-left text-xs leading-relaxed text-amber-700 transition-opacity hover:opacity-80 dark:text-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Queue may be stale — refresh to re-detect from current workspace data.
        </button>
      )}

      <div className="flex flex-wrap items-center gap-1.5 border-b border-border pb-3" role="group" aria-label="Filter by status">
        {STATUS_FILTERS.map((s) => (
          <button
            key={s.id}
            onClick={() => setStatus(s.id)}
            aria-pressed={status === s.id}
            className={cn('rounded-md px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', status === s.id ? 'bg-brand font-semibold text-white dark:text-[#111614]' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}
          >
            {s.label}
            {s.id === 'active' && counts ? ` (${counts.highImpact + counts.newCount + counts.inProgress})` : ''}
            {s.id === 'COMPLETED' && counts ? ` (${counts.completed})` : ''}
            {s.id === 'SNOOZED' && counts ? ` (${counts.snoozed})` : ''}
          </button>
        ))}
        <Select value={sort} onValueChange={setSort}>
          <SelectTrigger className="ml-auto w-40" aria-label="Sort opportunities"><SelectValue /></SelectTrigger>
          <SelectContent>
            {SORTS.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by type">
        {CATEGORY_FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => setCategory(f)}
            aria-pressed={category === f}
            className={cn('rounded-md px-2.5 py-1 font-mono text-[11px] capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', category === f ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}
          >
            {f === 'all' ? 'All types' : f.replace('-', ' ')}
            {counts?.byCategory[f] ? ` (${counts.byCategory[f]})` : ''}
          </button>
        ))}
      </div>

      {msg && <div role="status" className="border-y border-border py-2.5 font-mono text-xs text-muted-foreground">{msg}</div>}

      {loading ? (
        <ListSkeleton rows={3} />
      ) : error ? (
        <InlineError message={error} onRetry={() => load()} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Goal}
          title={status === 'active' ? 'Your growth engine has no urgent actions right now.' : 'Nothing here yet'}
          description={status === 'active'
            ? 'New opportunities surface as your site data changes — connect Search Console and publish to feed the queue.'
            : 'Items you snooze, complete, or dismiss will appear under their filters.'}
          actionLabel={status === 'active' ? 'Detect now' : undefined}
          onAction={status === 'active' ? () => refresh() : undefined}
        />
      ) : (
        <div className="space-y-3">
          {items.map((o, idx) => {
            const isNew = o.status === 'NEW' || o.status === 'SEEN';
            const openDetails = () => {
              if (o.status === 'NEW') mutate(o, { action: 'seen' }).catch(() => {});
              setSelected(o);
            };
            return (
              <OpportunityCard
                key={o.id}
                opp={{
                  id: o.id, title: o.title, category: o.category, priority: o.priority,
                  priorityScore: o.priorityScore, impact: o.impact, confidence: o.confidence,
                  effort: o.effort, explanation: o.explanation, actionLabel: o.actionLabel,
                  status: o.status, isEstimate: o.isEstimate,
                  factors: o.factors,
                }}
                rank={idx + 1}
                busy={busyId === o.id}
                onPrimary={() => goPrimary(o)}
                onSnooze={isNew ? () => mutate(o, { action: 'snooze', snoozePreset: 'tomorrow' }) : undefined}
                onDismiss={isNew ? () => mutate(o, { action: 'dismiss' }) : undefined}
                onComplete={o.status === 'IN_PROGRESS' ? () => mutate(o, { action: 'complete' }) : undefined}
                onOpenDetails={openDetails}
              />
            );
          })}
        </div>
      )}

      <OpportunityDetailDrawer
        opportunity={selected}
        onClose={() => setSelected(null)}
        onPrimary={goPrimary}
        onAction={mutate}
        busyId={busyId}
      />
    </div>
  );
}
