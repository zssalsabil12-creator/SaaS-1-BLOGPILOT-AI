'use client';

/**
 * Content Calendar — plan and manage the publishing pipeline on one surface.
 *
 * Real data only: DRAFT / SCHEDULED / PUBLISHED articles from /api/articles.
 * Actions reuse existing endpoints:
 *   - Reschedule / cancel → PATCH /api/articles/[id] (scheduledAt, status)
 *   - Publish now         → POST /api/articles/[id]/publish (quality-gated)
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useHydratedNow, utcMonthAnchor } from '@/hooks/use-hydration-safe-time';
import { toast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  CalendarClock, ChevronLeft, ChevronRight, Loader2, Globe, PenLine,
  Undo2, Check, CalendarDays, Inbox, Sparkles,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { PageHeader, SectionCard, InlineError, EmptyState, IntelligenceLoopBreadCrumb } from './dashboard-primitives';
import { useAppStore } from '@/lib/store';
import { getErrorMessage } from '@/lib/catch-unknown';

interface ArticleRow {
  id: string;
  title: string;
  status: string;
  targetKeyword: string | null;
  siteId: string | null;
  scheduledAt: string | null;
  publishedAt: string | null;
  publishedUrl: string | null;
  updatedAt: string;
  wordCount: number | null;
  seoScore: number | null;
}

const STATUS_META: Record<string, { label: string; dot: string; badge: string }> = {
  DRAFT: { label: 'Draft', dot: 'bg-slate-400', badge: 'border-border bg-muted text-foreground' },
  SCHEDULED: { label: 'Scheduled', dot: 'bg-amber-500', badge: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300' },
  PUBLISHED: { label: 'Published', dot: 'bg-emerald-500', badge: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
};

function statusMeta(status: string) {
  return STATUS_META[status] ?? STATUS_META.DRAFT;
}

function fmtDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function ContentCalendarPage() {
  const openEditor = useAppStore((s) => s.openEditor);
  const setDashboardTab = useAppStore((s) => s.setDashboardTab);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [articles, setArticles] = useState<ArticleRow[]>([]);
  // Hydration-safe clock: server and first client paint share the same
  // UTC-month anchor (deterministic); real local time only after mount.
  const now = useHydratedNow();
  const [cursor, setCursor] = useState(() => {
    const anchor = utcMonthAnchor();
    return new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rescheduleWhen, setRescheduleWhen] = useState('');
  const [busy, setBusy] = useState<'reschedule' | 'draft' | 'publish' | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/articles?limit=100');
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Failed to load articles');
      setArticles((json.data?.articles ?? []) as ArticleRow[]);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load articles'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  /** Item date on the calendar: scheduled → published → last updated. */
  const itemDate = useCallback((a: ArticleRow): Date => {
    const raw = a.status === 'SCHEDULED' && a.scheduledAt
      ? a.scheduledAt
      : a.status === 'PUBLISHED' && a.publishedAt
        ? a.publishedAt
        : a.updatedAt;
    return new Date(raw);
  }, []);

  const byDay = useMemo(() => {
    const map = new Map<string, ArticleRow[]>();
    for (const a of articles) {
      const key = fmtDay(itemDate(a));
      const list = map.get(key);
      if (list) list.push(a);
      else map.set(key, [a]);
    }
    return map;
  }, [articles, itemDate]);

  const counts = useMemo(() => ({
    draft: articles.filter((a) => a.status === 'DRAFT').length,
    scheduled: articles.filter((a) => a.status === 'SCHEDULED').length,
    published: articles.filter((a) => a.status === 'PUBLISHED').length,
  }), [articles]);

  const grid = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = first.getDay(); // Sunday-first grid
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ date: Date; inMonth: boolean } | null> = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push({ date: new Date(year, month, d), inMonth: true });
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [cursor]);

  const todayKey = fmtDay(now);
  const selected = articles.find((a) => a.id === selectedId) ?? null;

  async function reschedule() {
    if (!selected || !rescheduleWhen || busy) return;
    setBusy('reschedule');
    try {
      const res = await fetch(`/api/articles/${selected.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'SCHEDULED', scheduledAt: new Date(rescheduleWhen).toISOString() }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Reschedule failed');
      toast.success('Rescheduled');
      setSelectedId(null);
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Reschedule failed'));
    } finally {
      setBusy(null);
    }
  }

  async function moveToDraft() {
    if (!selected || busy) return;
    setBusy('draft');
    try {
      const res = await fetch(`/api/articles/${selected.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'DRAFT', scheduledAt: null }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Update failed');
      toast.success('Moved back to draft');
      setSelectedId(null);
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err, 'Update failed'));
    } finally {
      setBusy(null);
    }
  }

  async function publishNow() {
    if (!selected || busy) return;
    setBusy('publish');
    try {
      const res = await fetch(`/api/articles/${selected.id}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ siteId: selected.siteId ?? undefined }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        toast.success('Published!');
        setSelectedId(null);
        await load();
      } else if (json?.code === 'quality_gate') {
        const report = json.report as { errors?: string[]; warnings?: string[] } | undefined;
        const items = [...(report?.errors ?? []), ...(report?.warnings ?? [])];
        toast.error(items.length ? `Quality gate: ${items[0]}` : 'Quality gate blocked publishing');
      } else {
        throw new Error(json?.error || 'Publishing failed');
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Publishing failed'));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        title="Content Calendar"
        description="Plan → brief → generate → schedule → publish — your pipeline at a glance."
        icon={CalendarDays}
        kicker="Content"
        action={
          <Button size="sm" onClick={() => setDashboardTab('content-brief')} className="btn-brand rounded-xl font-semibold">
            <Sparkles className="mr-1.5 size-3.5" />New article
          </Button>
        }
      />
      <IntelligenceLoopBreadCrumb activeStep="publish" />

      {/* Pipeline strip */}
      <div className="grid gap-2 sm:grid-cols-3">
        {(['DRAFT', 'SCHEDULED', 'PUBLISHED'] as const).map((status) => {
          const meta = statusMeta(status);
          const n = status === 'DRAFT' ? counts.draft : status === 'SCHEDULED' ? counts.scheduled : counts.published;
          return (
            <div key={status} className="card-premium flex items-center gap-3 rounded-2xl border border-border px-4 py-3">
              <span className={cn('size-2.5 shrink-0 rounded-full', meta.dot)} aria-hidden />
              <div className="min-w-0">
                <p className="text-lg font-bold tabular-nums leading-none text-foreground">{n}</p>
                <p className="mt-0.5 text-[11px] uppercase tracking-wide text-muted-foreground">{meta.label}</p>
              </div>
            </div>
          );
        })}
      </div>

      {error && <InlineError message={error} onRetry={() => void load()} />}

      {loading ? (
        <div className="h-[420px] animate-pulse rounded-2xl border border-border bg-card/30" />
      ) : (
        <SectionCard
          title={cursor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
          icon={CalendarClock}
          action={
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="sm" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))} aria-label="Previous month" className="h-8 rounded-xl"><ChevronLeft className="size-4" /></Button>
              <Button variant="ghost" size="sm" onClick={() => setCursor(new Date())} className="h-8 rounded-xl text-xs">Today</Button>
              <Button variant="ghost" size="sm" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))} aria-label="Next month" className="h-8 rounded-xl"><ChevronRight className="size-4" /></Button>
            </div>
          }
        >
          <div className="grid grid-cols-7 gap-1" role="grid" aria-label="Content calendar month view">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="pb-1 text-center text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{d}</div>
            ))}
            {grid.map((cell, i) => {
              if (!cell) return <div key={`x${i}`} aria-hidden />;
              const key = fmtDay(cell.date);
              const items = byDay.get(key) ?? [];
              const isToday = key === todayKey;
              return (
                <div
                  key={key}
                  className={cn(
                    'min-h-[74px] rounded-lg border p-1.5 text-left transition-colors sm:min-h-[92px]',
                    cell.inMonth ? 'border-border/70 bg-card/40' : 'border-transparent bg-transparent opacity-40',
                    isToday && 'border-brand/40 bg-brand/5',
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className={cn('text-[10px] font-semibold tabular-nums', isToday ? 'text-brand' : 'text-muted-foreground')}>
                      {cell.date.getDate()}
                    </span>
                  </div>
                  <div className="mt-1 space-y-1">
                    {items.slice(0, 3).map((a) => {
                      const meta = statusMeta(a.status);
                      return (
                        <button
                          key={a.id}
                          onClick={() => { setSelectedId(a.id); setRescheduleWhen(a.scheduledAt ? a.scheduledAt.slice(0, 16) : ''); }}
                          className="flex w-full items-center gap-1 rounded-md bg-muted/60 px-1.5 py-1 text-left hover:bg-muted"
                        >
                          <span className={cn('size-1.5 shrink-0 rounded-full', meta.dot)} aria-hidden />
                          <span className="truncate text-[10px] leading-tight text-foreground">{a.title}</span>
                        </button>
                      );
                    })}
                    {items.length > 3 && <p className="px-1 text-[9px] text-muted-foreground">+{items.length - 3} more</p>}
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>
      )}

      {/* Selected article actions */}
      {selected && (
        <SectionCard
          title={selected.title}
          description={`${statusMeta(selected.status).label}${selected.targetKeyword ? ` · keyword: ${selected.targetKeyword}` : ''}${selected.wordCount ? ` · ${selected.wordCount.toLocaleString()} words` : ''}`}
          icon={CalendarClock}
          action={
            <Button variant="ghost" size="sm" onClick={() => setSelectedId(null)} aria-label="Close" className="h-8 rounded-xl">Close</Button>
          }
        >
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={statusMeta(selected.status).badge}>{statusMeta(selected.status).label}</Badge>
              {selected.seoScore !== null && <Badge variant="secondary" className="text-[10px]">SEO {selected.seoScore}</Badge>}
            </div>

            <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  {selected.status === 'SCHEDULED' ? 'Reschedule to' : 'Schedule for'}
                </label>
                <Input
                  type="datetime-local"
                  value={rescheduleWhen}
                  onChange={(e) => setRescheduleWhen(e.target.value)}
                  className="rounded-xl bg-muted/40"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button size="sm" onClick={reschedule} disabled={!rescheduleWhen || busy !== null} className="rounded-xl">
                  {busy === 'reschedule' ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <CalendarClock className="mr-1.5 size-3.5" />}
                  {selected.status === 'SCHEDULED' ? 'Reschedule' : 'Schedule'}
                </Button>
                {selected.status === 'SCHEDULED' && (
                  <Button size="sm" variant="outline" onClick={moveToDraft} disabled={busy !== null} className="rounded-xl">
                    {busy === 'draft' ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <Undo2 className="mr-1.5 size-3.5" />}
                    Back to draft
                  </Button>
                )}
                {selected.status !== 'PUBLISHED' && (
                  <Button size="sm" onClick={publishNow} disabled={busy !== null} className="rounded-xl btn-brand font-semibold">
                    {busy === 'publish' ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <Globe className="mr-1.5 size-3.5" />}
                    Publish now
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => openEditor(selected.id)} className="rounded-xl">
                  <PenLine className="mr-1.5 size-3.5" />Editor
                </Button>
              </div>
            </div>

            {selected.status === 'PUBLISHED' && selected.publishedUrl && (
              <p className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
                <Check className="size-3.5" />Live:
                <a href={selected.publishedUrl} target="_blank" rel="noopener noreferrer" className="truncate hover:underline">{selected.publishedUrl}</a>
              </p>
            )}
            {selected.status === 'DRAFT' && !selected.scheduledAt && (
              <p className="text-[11px] text-muted-foreground">Drafts are listed by last update. Pick a date to schedule this article.</p>
            )}
          </div>
        </SectionCard>
      )}

      {!loading && !error && articles.length === 0 && (
        <EmptyState
          icon={Inbox}
          title="Nothing on the calendar yet"
          description="Run the Content Pipeline on a keyword, approve the AI brief, and the generated article will land here for scheduling."
          actionLabel="Start the Content Pipeline"
          onAction={() => setDashboardTab('content-brief')}
        />
      )}
    </div>
  );
}
