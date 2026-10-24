'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Database, Loader2, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';

interface SyncSite {
  id: string;
  name: string;
  gscProperty: string | null;
  gscLastSyncAt: string | null;
  gscLastSyncStatus: string | null;
  gscLastError: string | null;
  gscSnapshotRows: number;
  freshnessDays: number | null;
}

/**
 * GSC snapshot sync status (reads only — never triggers external calls).
 * Manual sync is an explicit, rate-limited action per site.
 */
export function GscSyncCard() {
  const [sites, setSites] = useState<SyncSite[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      setLoading(true);
      const res = await fetch('/api/gsc/sync', { signal });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Failed to load sync status');
      setSites((json.data.sites as SyncSite[]).filter((s) => s.gscProperty));
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setMsg(err instanceof Error ? err.message : 'Failed to load sync status');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const c = new AbortController();
    load(c.signal);
    return () => c.abort();
  }, [load]);

  const syncNow = async (siteId: string) => {
    setSyncingId(siteId);
    setMsg(null);
    try {
      const res = await fetch('/api/gsc/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ siteId, windowDays: 28 }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Sync failed');
      setMsg(
        json.data.skippedAsFresh
          ? 'Already fresh — synced within the last 6 hours.'
          : `Synced ${json.data.dateRange.startDate} → ${json.data.dateRange.endDate}: ${json.data.rowsInserted} new, ${json.data.rowsUpdated} updated.`,
      );
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Sync failed');
    } finally {
      setSyncingId(null);
    }
  };

  if (loading) {
    return <div className="h-20 animate-pulse rounded-2xl border border-border bg-card/40" />;
  }
  if (sites.length === 0) return null;

  return (
    <Card className="card-premium">
      <CardContent className="space-y-3 p-5">
        <div className="flex items-center gap-2">
          <Database className="size-4 text-cyan-400" />
          <p className="text-sm font-semibold">Search Console history</p>
          <Badge variant="secondary" className="ml-auto text-[10px]">daily auto-sync + manual</Badge>
        </div>
        {msg && <p className="text-xs text-muted-foreground">{msg}</p>}
        <ul className="space-y-2">
          {sites.map((s) => (
            <li key={s.id} className="flex flex-col gap-2 rounded-xl border border-border/60 p-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium">{s.name}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {s.gscLastSyncAt
                    ? `${s.gscSnapshotRows.toLocaleString()} rows · last synced ${s.freshnessDays === 0 ? 'today' : `${s.freshnessDays}d ago`} · ${s.gscLastSyncStatus}`
                    : 'Never synced — run the first 28-day backfill.'}
                  {s.gscLastSyncStatus === 'error' && s.gscLastError ? ` · ${s.gscLastError}` : ''}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={syncingId === s.id}
                onClick={() => syncNow(s.id)}
                className={cn(syncingId === s.id && 'opacity-70')}
              >
                {syncingId === s.id ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : <RefreshCw className="mr-1 size-3.5" />}
                Sync now
              </Button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
