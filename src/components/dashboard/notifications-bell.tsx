'use client';

import { useState, useEffect, useCallback } from 'react';
import { Bell } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/lib/store';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';

interface ActivityItem {
  id: string;
  agent: string;
  action: string;
  targetLabel: string | null;
  status: string;
  createdAt: string;
}

function ageLabel(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function statusDot(status: string): string {
  if (status === 'success') return 'bg-emerald-500';
  if (status === 'failed') return 'bg-rose-500';
  if (status === 'pending_approval') return 'bg-amber-500';
  return 'bg-muted-foreground/50';
}

/**
 * Workspace notification bell: pending autopilot approvals + recent agent
 * activity, backed by the existing /api/activity feed. Badge shows the
 * pending-approval count only — success noise never badges.
 */
export function NotificationsBell() {
  const setDashboardTab = useAppStore((s) => s.setDashboardTab);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [pending, setPending] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch('/api/activity?status=all&limit=6', { signal });
      if (!res.ok) return;
      const j = await res.json();
      if (j?.ok) {
        if (Array.isArray(j.data?.activities)) setItems(j.data.activities as ActivityItem[]);
        if (typeof j.data?.pendingCount === 'number') setPending(j.data.pendingCount as number);
      }
    } catch { /* bell is additive — never blocks the shell */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    const c = new AbortController();
    load(c.signal);
    const t = setInterval(() => load(), 60_000);
    return () => { c.abort(); clearInterval(t); };
  }, [load]);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  const goAutopilot = () => {
    setOpen(false);
    setDashboardTab('autopilot');
  };

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          className="relative flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={pending > 0 ? `${pending} pending approvals — open notifications` : 'Open notifications'}
        >
          <Bell className="size-4" aria-hidden />
          {pending > 0 && (
            <span className="tnum absolute -right-0.5 -top-0.5 flex min-h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold leading-none text-white">
              {pending > 9 ? '9+' : pending}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <DropdownMenuLabel className="flex items-center justify-between">
          <span>Notifications</span>
          {pending > 0 && (
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-400">
              {pending} to review
            </span>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {loading ? (
          <div className="space-y-2 px-2 py-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded-lg bg-muted/60" style={{ animationDelay: `${i * 90}ms` }} />
            ))}
          </div>
        ) : items.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-muted-foreground">
            Nothing yet — autopilot actions and approvals will appear here.
          </p>
        ) : (
          <ul className="max-h-72 overflow-y-auto py-1">
            {items.map((a) => (
              <li key={a.id}>
                <button
                  onClick={goAutopilot}
                  className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <span className={cn('mt-1.5 size-1.5 shrink-0 rounded-full', statusDot(a.status))} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium">{a.targetLabel || a.action.replace(/_/g, ' ')}</span>
                    <span className="block truncate text-[10px] capitalize text-muted-foreground">
                      {a.agent.replace(/_/g, ' ')} · {a.status.replace(/_/g, ' ')} · {ageLabel(a.createdAt)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <DropdownMenuSeparator />
        <div className="p-2">
          <Button size="sm" variant="outline" className="w-full rounded-lg" onClick={goAutopilot}>
            Open Autopilot approvals
          </Button>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
