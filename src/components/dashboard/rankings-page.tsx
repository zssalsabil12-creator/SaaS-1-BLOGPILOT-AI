'use client';

import { useCallback, useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/lib/store';
import { BarChart3, Eye, MousePointerClick, Search, TrendingUp, type LucideIcon } from 'lucide-react';
import { PageHeader, SectionCard, EmptyState, InlineError } from './dashboard-primitives';

interface RankingRow {
  key: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

interface RankingsResponse {
  ok: boolean;
  gsc: {
    connected: boolean;
    reason?: string;
    error?: string;
    site: { id: string; name: string; url: string; gscProperty: string } | null;
    period: { startDate: string; endDate: string } | null;
    totals: {
      current: { clicks: number; impressions: number; ctr: number; position: number };
      previous: { clicks: number; impressions: number; ctr: number; position: number };
    } | null;
    topQueries: RankingRow[];
    topPages: RankingRow[];
  };
}

const numberFormat = new Intl.NumberFormat('en-US');

function Metric({ label, value, icon: Icon }: { label: string; value: string; icon: LucideIcon }) {
  return (
    <div className="rounded-2xl border border-border/70 bg-card/50 p-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className="size-4" />
        {label}
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-foreground">{value}</p>
    </div>
  );
}

function RankingTable({ rows, kind }: { rows: RankingRow[]; kind: 'query' | 'page' }) {
  const queryCtr = kind === 'query';
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[650px] text-left text-sm">
        <thead>
          <tr className="border-b border-border text-[11px] uppercase tracking-wide text-muted-foreground">
            <th className="px-3 py-3 font-semibold">{queryCtr ? 'Search query' : 'Page'}</th>
            <th className="px-3 py-3 text-right font-semibold">Avg. position</th>
            <th className="px-3 py-3 text-right font-semibold">Clicks</th>
            <th className="px-3 py-3 text-right font-semibold">Impressions</th>
            <th className="px-3 py-3 text-right font-semibold">CTR</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={5} className="px-3 py-8 text-center text-sm text-muted-foreground">
                No Search Console rows are available for this period yet.
              </td>
            </tr>
          ) : rows.map((row) => (
            <tr key={row.key} className="border-b border-border/50 last:border-0">
              <td className="max-w-[360px] truncate px-3 py-3 font-medium text-foreground" title={row.key}>{row.key}</td>
              <td className="px-3 py-3 text-right tabular-nums">{row.position.toFixed(1)}</td>
              <td className="px-3 py-3 text-right tabular-nums">{numberFormat.format(row.clicks)}</td>
              <td className="px-3 py-3 text-right tabular-nums">{numberFormat.format(row.impressions)}</td>
              <td className="px-3 py-3 text-right tabular-nums">
                {(queryCtr ? row.ctr * 100 : row.ctr).toFixed(1)}%
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function RankingsPage() {
  const setDashboardTab = useAppStore((state) => state.setDashboardTab);
  const [range, setRange] = useState(30);
  const [data, setData] = useState<RankingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (days: number) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/dashboard/overview?days=${days}`, { cache: 'no-store' });
      const payload = await response.json();
      if (!response.ok || !payload?.ok || !payload?.gsc) {
        throw new Error(payload?.error || 'Unable to load ranking data.');
      }
      setData(payload as RankingsResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load ranking data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(range); }, [load, range]);

  const gsc = data?.gsc;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Search Rankings"
        kicker="Discover"
        icon={BarChart3}
        description="Real search-query and page performance from your connected Google Search Console property."
        action={
          <div className="flex items-center gap-1">
            {[7, 30, 90].map((days) => (
              <Button
                key={days}
                size="sm"
                variant={range === days ? 'default' : 'outline'}
                onClick={() => setRange(days)}
                className="rounded-lg"
              >
                {days}D
              </Button>
            ))}
          </div>
        }
      />

      {error ? (
        <InlineError message={error} onRetry={() => void load(range)} />
      ) : loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-24 animate-pulse rounded-2xl border border-border bg-card/40" />
          ))}
          <div className="h-64 animate-pulse rounded-2xl border border-border bg-card/40 sm:col-span-2 lg:col-span-4" />
        </div>
      ) : !gsc?.connected ? (
        <EmptyState
          icon={Search}
          title="Connect Google Search Console"
          description={gsc?.error || 'Connect Google Search Console to a site in your workspace to see real query positions, clicks, impressions, and click-through rates here. BlogPilot does not invent ranking data.'}
          actionLabel="Manage connected sites"
          onAction={() => setDashboardTab('connected-sites')}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="secondary" className="border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
              Live Search Console data
            </Badge>
            <span>{gsc.site?.name ?? 'Connected site'}</span>
            {gsc.period && <span>· {gsc.period.startDate} to {gsc.period.endDate}</span>}
          </div>

          {gsc.totals && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Metric label="Clicks" value={numberFormat.format(gsc.totals.current.clicks)} icon={MousePointerClick} />
              <Metric label="Impressions" value={numberFormat.format(gsc.totals.current.impressions)} icon={Eye} />
              <Metric label="Average CTR" value={`${gsc.totals.current.ctr.toFixed(1)}%`} icon={TrendingUp} />
              <Metric label="Average position" value={gsc.totals.current.position.toFixed(1)} icon={BarChart3} />
            </div>
          )}

          <SectionCard title="Top search queries" description="Queries with at least 100 impressions in the selected period, ordered by impressions." icon={Search}>
            <RankingTable rows={gsc.topQueries} kind="query" />
          </SectionCard>

          <SectionCard title="Top pages" description="Pages receiving search impressions, with their average position." icon={TrendingUp}>
            <RankingTable rows={gsc.topPages} kind="page" />
          </SectionCard>
        </>
      )}
    </div>
  );
}
