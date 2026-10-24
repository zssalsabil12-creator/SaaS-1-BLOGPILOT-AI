'use client';

/**
 * Global site switcher (Phase 11 §2–3). One canonical site context for the
 * workspace: 'all' or one site id, persisted per browser. Switching reloads
 * site-scoped data everywhere that consumes the scope; deep-link state is
 * preserved because navigation stays in-app (no reloads).
 */

import { useState, useEffect, useCallback } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Globe, LayoutGrid } from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { cn } from '@/lib/utils';

interface SwitcherSite {
  id: string;
  name: string;
  url: string;
  isActive: boolean;
  attentionCount: number;
  client: { id: string; name: string } | null;
}

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function SiteSwitcher({ collapsed }: { collapsed?: boolean }) {
  const siteScope = useAppStore((s) => s.siteScope);
  const setSiteScope = useAppStore((s) => s.setSiteScope);
  const [sites, setSites] = useState<SwitcherSite[]>([]);
  const [total, setTotal] = useState(0);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch('/api/sites/overview', { signal });
      const json = await res.json();
      if (!res.ok || !json.ok) return;
      const list = (json.data.sites as SwitcherSite[]) ?? [];
      setSites(list);
      setTotal(json.data.totals?.sites ?? list.length);
    } catch { /* switcher stays usable with 'all' */ }
  }, []);

  useEffect(() => {
    const c = new AbortController();
    const run = async () => {
      await load(c.signal);
    };
    void run();
    return () => c.abort();
  }, [load]);

  // Drop a stale persisted scope (site deleted) back to 'all'.
  useEffect(() => {
    if (sites.length === 0) return;
    const current = useAppStore.getState().siteScope;
    if (current !== 'all' && !sites.some((s) => s.id === current)) {
      useAppStore.getState().setSiteScope('all');
    }
  }, [sites]);

  if (collapsed) {
    const current = sites.find((s) => s.id === siteScope);
    return (
      <div className="flex justify-center px-2 pb-2" title={current ? `${current.name} (${domainOf(current.url)})` : 'All sites'}>
        <Globe className="size-[18px] text-muted-foreground" aria-label="Site context" />
      </div>
    );
  }

  return (
    <div className="px-3 pb-2">
      <Select value={siteScope} onValueChange={setSiteScope}>
        <SelectTrigger className="w-full" aria-label="Site context">
          <SelectValue placeholder="All sites" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">
            <span className="flex items-center gap-2">
              <LayoutGrid className="size-3.5 text-muted-foreground" />
              All sites{total > 0 ? ` (${total})` : ''}
            </span>
          </SelectItem>
          {sites.map((s) => (
            <SelectItem key={s.id} value={s.id}>
              <span className="flex items-center gap-2">
                <span className={cn('size-1.5 rounded-full', !s.isActive ? 'bg-muted-foreground/40' : s.attentionCount > 0 ? 'bg-amber-500' : 'bg-emerald-500')} />
                <span className="truncate">{s.name}</span>
                <span className="truncate text-[11px] text-muted-foreground">{domainOf(s.url)}</span>
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
