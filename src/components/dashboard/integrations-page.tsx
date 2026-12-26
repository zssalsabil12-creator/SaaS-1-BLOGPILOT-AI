'use client';

/**
 * Integration center (Phase 11 §16–18). Every supported service with honest
 * health from real rows: connected state, last sync, last error, and the
 * exact next step. Secrets never appear — presence only.
 */

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MinusCircle } from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { cn } from '@/lib/utils';
import { mapCoreHealthToIntegration } from '@/lib/integrations/environment-readiness';
import { EmptyState, InlineError, ListSkeleton, PageHeader, IntelligenceLoopBreadCrumb } from './dashboard-primitives';

interface Integration {
  id: string;
  category: string;
  name: string;
  connected: boolean;
  detail: string;
  lastSyncAt: string | null;
  lastError: string | null;
  setupLocation?: 'server';
}

interface SiteRow {
  id: string; name: string; platform: string; isActive: boolean;
  hasCredentials: boolean; gscProperty: string | null;
  gscLastSyncAt: string | null; gscLastSyncStatus: string; gscLastError: string | null;
  lastSyncAt: string | null;
}

const CATEGORY_LABEL: Record<string, string> = {
  search: 'Search',
  publishing: 'Publishing',
  payments: 'Payments',
  data: 'Data providers',
  monetization: 'Monetization',
  application: 'Application health',
};

function ageLabel(iso: string | null): string {
  if (!iso) return 'never';
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export function IntegrationsPage() {
  const setDashboardTab = useAppStore((s) => s.setDashboardTab);
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [sites, setSites] = useState<SiteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [res, healthResult] = await Promise.all([
        fetch('/api/integrations', { signal }),
        fetch('/api/health', { signal })
          .then(async (healthResponse) => ({
            httpOk: healthResponse.ok,
            payload: await healthResponse.json().catch(() => null),
          }))
          .catch((healthError: unknown) => {
            if (signal?.aborted) throw healthError;
            return { httpOk: false, payload: null };
          }),
      ]);
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Failed to load integrations');
      const coreHealth = mapCoreHealthToIntegration(healthResult.payload, healthResult.httpOk);
      setIntegrations([...(json.data.integrations as Integration[]), coreHealth]);
      setSites(json.data.sites as SiteRow[]);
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

  const grouped = (() => {
    const map = new Map<string, Integration[]>();
    for (const i of integrations) {
      const list = map.get(i.category) ?? [];
      list.push(i);
      map.set(i.category, list);
    }
    return [...map.entries()];
  })();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Integrations"
        description="Every connected service, its health, and what to do when something fails."
      />
      <IntelligenceLoopBreadCrumb activeStep="discover" />

      {loading ? (
        <ListSkeleton rows={3} />
      ) : error ? (
        <InlineError message={error} onRetry={() => load()} />
      ) : integrations.length === 0 ? (
        <EmptyState
          icon={MinusCircle}
          title="No integrations yet."
          description="Connect a publishing destination or bind Search Console to unlock the growth engine."
          actionLabel="Connect a site"
          onAction={() => setDashboardTab('connected-sites')}
        />
      ) : (
        <>
          {grouped.map(([cat, list]) => (
            <section key={cat} aria-label={`${cat} integrations`}>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                {CATEGORY_LABEL[cat] ?? cat}
              </p>
              <div className="space-y-2">
                {list.map((i) => (
                  <Card key={i.id} className="border-border/60">
                    <CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold">{i.name}</p>
                          <Badge variant="secondary" className={cn('text-[10px]', i.connected ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-amber-500/10 text-amber-700 dark:text-amber-300')}>
                            {i.connected ? 'Connected' : 'Attention'}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">{i.detail}</p>
                        {i.lastError && (
                          <p className="mt-0.5 text-[11px] text-red-500 dark:text-red-400">Last error: {i.lastError}</p>
                        )}
                        {!i.setupLocation && <p className="mt-0.5 text-[11px] text-muted-foreground">Last sync: {ageLabel(i.lastSyncAt)}</p>}
                      </div>
                      {!i.connected && (i.setupLocation === 'server' ? (
                        <Badge variant="outline" className="shrink-0 text-[10px]">Netlify environment</Badge>
                      ) : (
                        <Button size="sm" variant="outline" className="shrink-0" onClick={() => setDashboardTab(i.category === 'monetization' ? 'affiliate-campaigns' : i.category === 'payments' ? 'billing' : 'connected-sites')}>
                          Fix connection
                        </Button>
                      ))}
                    </CardContent>
                  </Card>
                ))}
              </div>
            </section>
          ))}

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Per-site connection detail</CardTitle></CardHeader>
            <CardContent className="p-5 pt-0">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
                      <th className="py-2 pr-3 font-semibold">Site</th>
                      <th className="py-2 pr-3 font-semibold">Publishing</th>
                      <th className="py-2 pr-3 font-semibold">Search Console</th>
                      <th className="py-2 font-semibold">Last sync</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sites.map((s) => (
                      <tr key={s.id} className="border-b border-border/40 last:border-0">
                        <td className="py-2 pr-3 font-medium">{s.name}</td>
                        <td className="py-2 pr-3 text-muted-foreground">
                          {!s.isActive ? 'Deactivated' : s.hasCredentials ? `${s.platform} ready` : `${s.platform} — credentials missing`}
                        </td>
                        <td className="py-2 pr-3 text-muted-foreground">
                          {!s.gscProperty ? 'Not bound' : s.gscLastSyncStatus === 'error'
                            ? `Failed${s.gscLastError ? ` — ${s.gscLastError}` : ''}`
                            : `Bound · synced ${ageLabel(s.gscLastSyncAt)}`}
                        </td>
                        <td className="py-2 text-muted-foreground">{ageLabel(s.lastSyncAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
