'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Loader2, History, Wrench } from 'lucide-react';
import { useAppStore } from '@/lib/store';
import type { DecaySignal } from '@/lib/growth/types';
import { RecoveryBriefDialog } from './recovery-brief-dialog';
import { PageHeader, EmptyState, InlineError, ListSkeleton, IntelligenceLoopBreadCrumb } from './dashboard-primitives';

export function ContentDecayPage() {
  const openEditor = useAppStore((s) => s.openEditor);
  const setDashboardTab = useAppStore((s) => s.setDashboardTab);
  const [signals, setSignals] = useState<DecaySignal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [brief, setBrief] = useState<Record<string, string>>({});
  const [briefLoading, setBriefLoading] = useState<string | null>(null);
  const [fullBriefFor, setFullBriefFor] = useState<{ articleId: string; title: string } | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/growth/decay', { signal });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Failed to detect decay');
      const list = json.data.signals as DecaySignal[];
      setSignals(list);
      // Deep link: open one article's recovery brief (?tab=decay&article=<id>).
      try {
        const articleId = useAppStore.getState().consumeParams().article;
        if (articleId) {
          const match = list.find((s) => s.articleId === articleId);
          setFullBriefFor({ articleId, title: match?.title ?? 'Recovery brief' });
        }
      } catch { /* params unavailable */ }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Failed to detect');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const c = new AbortController();
    load(c.signal);
    return () => c.abort();
  }, [load]);

  const refreshBrief = async (s: DecaySignal) => {
    setBriefLoading(s.articleId + s.signal);
    try {
      const res = await fetch('/api/growth/opportunities/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ opportunityId: `decay:${s.articleId}`, articleId: s.articleId, action: 'refresh-brief' }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Brief failed');
      setBrief((b) => ({ ...b, [s.articleId + s.signal]: json.data.brief as string }));
    } catch (err) {
      setBrief((b) => ({ ...b, [s.articleId + s.signal]: err instanceof Error ? err.message : 'Brief failed' }));
    } finally {
      setBriefLoading(null);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        kicker="Recovery"
        title="Decay & recovery"
        description='Revenue recovery opportunities — not just "update article". Each signal includes a recovery plan.'
      />
      <IntelligenceLoopBreadCrumb activeStep="optimize" />

      {loading ? (
        <ListSkeleton rows={2} />
      ) : error ? (
        <InlineError message={error} onRetry={() => load()} />
      ) : signals.length === 0 ? (
        <EmptyState
          icon={History}
          title="No decay detected — your library looks fresh."
          description="Risk grows after ~90 days untouched. Connect Search Console so declines are measured, not guessed."
          actionLabel="Open opportunities"
          onAction={() => setDashboardTab('opportunities')}
        />
      ) : (
        <div className="space-y-3">
          {signals.map((s) => (
            <Card key={`${s.articleId}-${s.signal}`}><CardContent className="space-y-3 p-5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold">{s.title}</p>
                <Badge variant="secondary" className="text-[10px] capitalize">{s.signal.replace('-', ' ')}</Badge>
              </div>
              <p className="text-xs text-muted-foreground">{s.detail}</p>
              <ol className="space-y-1">
                {s.recoverySteps.map((st, i) => <li key={i} className="text-xs text-muted-foreground">{i + 1}. {st}</li>)}
              </ol>
              {brief[s.articleId + s.signal] && <p className="rounded-xl bg-muted/40 p-3 text-xs leading-relaxed">{brief[s.articleId + s.signal]}</p>}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" disabled={briefLoading === s.articleId + s.signal} onClick={() => refreshBrief(s)}>
                  {briefLoading === s.articleId + s.signal ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : null} Get refresh brief
                </Button>
                <Button size="sm" variant="outline" onClick={() => setFullBriefFor({ articleId: s.articleId, title: s.title })}>
                  <Wrench className="mr-1 size-3.5" /> Full recovery brief
                </Button>
                <Button size="sm" onClick={() => openEditor(s.articleId)}>Open & recover</Button>
              </div>
            </CardContent></Card>
          ))}
        </div>
      )}
      <RecoveryBriefDialog
        articleId={fullBriefFor?.articleId ?? null}
        articleTitle={fullBriefFor?.title}
        opportunityId={null}
        open={fullBriefFor !== null}
        onClose={() => setFullBriefFor(null)}
      />
    </div>
  );
}
