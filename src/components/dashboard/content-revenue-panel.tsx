'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Loader2, ArrowRight, TrendingUp, TrendingDown, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/lib/store';
import type { ContentRevenueScore } from '@/lib/growth/types';
import { RecoveryBriefDialog } from './recovery-brief-dialog';

export function ContentRevenuePanel({ articleId }: { articleId: string | null }) {
  const setDashboardTab = useAppStore((s) => s.setDashboardTab);
  const [score, setScore] = useState<ContentRevenueScore | null>(null);
  const [loading, setLoading] = useState(false);
  const [briefOpen, setBriefOpen] = useState(false);

  const load = useCallback(async (signal?: AbortSignal) => {
    if (!articleId) {
      setScore(null);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/growth/article-score?articleId=${encodeURIComponent(articleId)}`, { signal });
      const json = await res.json();
      if (res.ok && json.ok) setScore(json.data as ContentRevenueScore);
    } catch {
      // silent — panel is supplementary
    } finally {
      setLoading(false);
    }
  }, [articleId]);

  useEffect(() => {
    const c = new AbortController();
    load(c.signal);
    return () => c.abort();
  }, [load]);

  if (!articleId) return null;
  if (loading) return <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="size-3.5 animate-spin" /> Scoring revenue…</div>;
  if (!score) return null;

  const rows: Array<[string, number | null]> = [
    ['SEO', score.seoScore],
    ['Quality', score.contentQuality],
    ['Intent match', score.intentMatch],
    ['Ranking', score.rankingPotential],
    ['AI visibility', score.aiVisibility],
    ['Monetization', score.monetizationScore],
    ['Conversion', score.conversionPotential],
  ];

  return (
    <>
    <Card className="border-foreground/10">
      <CardContent className="space-y-2 p-4">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold">Content Revenue Score</p>
          <p className="text-xl font-bold tabular-nums">{score.total}<span className="text-xs text-muted-foreground">/100</span></p>
        </div>
        {rows.map(([label, v]) => (
          <div key={label}>
            <div className="flex justify-between text-[10px] text-muted-foreground"><span>{label}</span><span className="tabular-nums">{v ?? '—'}</span></div>
            <div className="h-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-foreground/70" style={{ width: `${v ?? 0}%` }} /></div>
          </div>
        ))}
        <ul className="space-y-0.5 pt-1">
          {score.why.slice(0, 4).map((w, i) => <li key={i} className="text-[11px] text-muted-foreground">• {w}</li>)}
        </ul>
        {score.revenueIntel && (
          <div className="space-y-1.5 rounded-xl border border-border/60 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Revenue intelligence (28d)</p>
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              {score.revenueIntel.trendPct !== null ? (
                <span className={cn('flex items-center gap-1 tabular-nums', score.revenueIntel.trendPct >= 0 ? 'text-emerald-400' : 'text-red-400')}>
                  {score.revenueIntel.trendPct >= 0 ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
                  {score.revenueIntel.trendPct >= 0 ? '+' : ''}{score.revenueIntel.trendPct.toFixed(1)}%
                </span>
              ) : <span className="text-muted-foreground">trend n/a</span>}
              {score.revenueIntel.risk !== 'healthy' && (
                <Badge variant="secondary" className="border-amber-500/20 bg-amber-500/10 text-[9px] uppercase text-amber-400">
                  {score.revenueIntel.risk} risk
                </Badge>
              )}
              {score.revenueIntel.quality && score.revenueIntel.quality !== 'VERIFIED' && (
                <span className="text-[10px] text-muted-foreground">attribution: {score.revenueIntel.quality}</span>
              )}
            </div>
            {score.revenueIntel.topOffer && (
              <p className="text-[11px] text-muted-foreground">Top offer: <span className="text-foreground/80">{score.revenueIntel.topOffer}</span></p>
            )}
            {score.revenueIntel.recoveryWarning && (
              <button onClick={() => setBriefOpen(true)} className="flex w-full items-start gap-1.5 rounded-lg bg-amber-500/10 p-2 text-left text-[11px] text-amber-300 transition-colors hover:bg-amber-500/15">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                {score.revenueIntel.recoveryWarning}
              </button>
            )}
          </div>
        )}
        <Button
          size="sm"
          variant="outline"
          className="mt-1 w-full"
          onClick={() => {
            try { sessionStorage.setItem('monetizeArticle', articleId); } catch { /* noop */ }
            setDashboardTab('monetization');
          }}
        >
          Analyze monetization <ArrowRight className="ml-1 size-3.5" />
        </Button>
      </CardContent>
    </Card>
    <RecoveryBriefDialog
      articleId={articleId}
      articleTitle={score.title}
      opportunityId={null}
      open={briefOpen}
      onClose={() => setBriefOpen(false)}
    />
    </>
  );
}
