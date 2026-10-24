'use client';

/**
 * Usage center (Phase 11 §14–15). Real counters only: plan, credits,
 * sites vs limits, opportunities, GSC, AI usage, autopilot runs, content.
 * Failed operations never double-charge — metering follows the
 * consume-then-refund pattern and cached wording never charges.
 */

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useAppStore } from '@/lib/store';
import { EmptyState, InlineError, StatSkeleton } from './dashboard-primitives';
import { Gauge } from 'lucide-react';

interface UsageData {
  plan: { id: string; name: string; suspended: boolean; creditsPerMonth: number; maxSites: number };
  credits: { balance: number; lifetimeUsed: number; note: string };
  sites: { used: number; limit: number };
  opportunities: { open: number; byStatus: Record<string, number> };
  gsc: { snapshotRows: number; lastSyncAt: string | null; lastStatus: string };
  aiUsage30d: Array<{ operation: string; calls: number; failed: number; credits: number }>;
  autopilotRuns30d: number;
  content: { generated30d: number; publishedTotal: number };
}

function Bar({ used, limit }: { used: number; limit: number }) {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  return (
    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
      <div className="h-full rounded-full bg-foreground" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function UsagePage() {
  const setDashboardTab = useAppStore((s) => s.setDashboardTab);
  const [data, setData] = useState<UsageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/usage', { signal });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Failed to load usage');
      setData(json.data as UsageData);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const c = new AbortController();
    load(c.signal);
    return () => c.abort();
  }, [load]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Usage</h1>
        <p className="mt-1 text-sm text-muted-foreground">Credits, limits and consumption — every number from your real ledger.</p>
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-3">{[0, 1, 2].map((i) => <StatSkeleton key={i} />)}</div>
      ) : error || !data ? (
        <InlineError message={error ?? 'No usage data'} onRetry={() => load()} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Card>
              <CardContent className="p-5">
                <div className="flex items-center gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Plan</p>
                  {data.plan.suspended && <Badge variant="secondary" className="bg-red-500/10 text-[10px] text-red-400">suspended</Badge>}
                </div>
                <p className="mt-1 text-2xl font-bold">{data.plan.name}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{data.credits.balance} credits available</p>
                <Bar used={data.credits.lifetimeUsed} limit={Math.max(data.credits.lifetimeUsed + data.credits.balance, 1)} />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Sites</p>
                <p className="mt-1 text-2xl font-bold tabular-nums">{data.sites.used}<span className="text-sm font-normal text-muted-foreground">/{data.sites.limit}</span></p>
                <p className="mt-0.5 text-xs text-muted-foreground">Connected destinations</p>
                <Bar used={data.sites.used} limit={data.sites.limit} />
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Open opportunities</p>
                <p className="mt-1 text-2xl font-bold tabular-nums">{data.opportunities.open}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">Tracked across your sites</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">AI usage · 30 days</CardTitle></CardHeader>
              <CardContent className="space-y-1.5 p-5 pt-0">
                {data.aiUsage30d.length === 0 && <p className="text-xs text-muted-foreground">No metered AI calls in the last 30 days.</p>}
                {data.aiUsage30d.map((a) => (
                  <div key={a.operation} className="flex items-center justify-between gap-2 rounded-lg border border-border/60 px-2.5 py-1.5 text-xs">
                    <span className="font-mono">{a.operation}</span>
                    <span className="tabular-nums text-muted-foreground">{a.calls} calls · {a.failed} failed · {a.credits} credits</span>
                  </div>
                ))}
                <p className="text-[11px] text-muted-foreground">{data.credits.note}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Activity · 30 days</CardTitle></CardHeader>
              <CardContent className="space-y-1.5 p-5 pt-0">
                {[
                  ['Autopilot runs', String(data.autopilotRuns30d)],
                  ['Articles generated', String(data.content.generated30d)],
                  ['Articles published (all time)', String(data.content.publishedTotal)],
                  ['GSC snapshot rows', data.gsc.snapshotRows.toLocaleString()],
                  ['GSC last sync', data.gsc.lastSyncAt ? new Date(data.gsc.lastSyncAt).toLocaleString() : data.gsc.lastStatus],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-2 rounded-lg border border-border/60 px-2.5 py-1.5 text-xs">
                    <span>{k}</span>
                    <span className="tabular-nums text-muted-foreground">{v}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          {data.plan.suspended && (
            <EmptyState
              icon={Gauge}
              title="Subscription inactive — paid capabilities are paused."
              description="Your data is preserved. Reactivate to reconnect publishing, autopilot levels 2–3, and team features."
              actionLabel="Open billing"
              onAction={() => setDashboardTab('billing')}
            />
          )}
        </>
      )}
    </div>
  );
}
