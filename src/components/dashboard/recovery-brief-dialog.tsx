'use client';

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Loader2, Wrench, History } from 'lucide-react';
import { cn } from '@/lib/utils';

interface BriefEvidence {
  label: string;
  before: string;
  after: string;
  change: string | null;
  source: string;
}

interface BriefRecommendation {
  action: string;
  title: string;
  detail: string;
  executable: boolean;
  executor: string;
  deepLinkTab: string;
}

interface Brief {
  articleId: string;
  title: string;
  priority: string;
  evidence: BriefEvidence[];
  recommendations: BriefRecommendation[];
  baseline: Record<string, unknown>;
  warnings: string[];
}

interface MeasureMetric {
  label: string;
  before: string;
  after: string;
  changePct: number | null;
  source: string;
  basedOn: string;
}

const ACTION_LABEL: Record<string, string> = {
  REFRESH_CONTENT: 'Manual edit',
  IMPROVE_TITLE: 'Manual edit',
  IMPROVE_CTA: 'Auto-apply',
  REVIEW_AFFILIATE_OFFER: 'Auto-apply',
  IMPROVE_INTERNAL_LINKS: 'Manual edit',
  UPDATE_COMPARISON: 'Auto-apply',
  UPDATE_METADATA: 'Auto-apply',
  IMPROVE_AI_READINESS: 'Manual edit',
};

export function RecoveryBriefDialog({
  articleId,
  articleTitle,
  opportunityId,
  open,
  onClose,
}: {
  articleId: string | null;
  articleTitle?: string;
  opportunityId?: string | null;
  open: boolean;
  onClose: () => void;
}) {
  const [brief, setBrief] = useState<Brief | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [applying, setApplying] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [measure, setMeasure] = useState<{ metrics: MeasureMetric[]; warnings: string[]; appliedAt: string; windowDays: number } | null>(null);
  const [measuring, setMeasuring] = useState(false);

  const load = useCallback(async () => {
    if (!articleId || !open) return;
    setLoading(true);
    setError(null);
    setBrief(null);
    setResult(null);
    setMeasure(null);
    setSelected([]);
    try {
      const res = await fetch(`/api/growth/recovery/brief?articleId=${encodeURIComponent(articleId)}`);
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Brief failed');
      setBrief(json.data.brief as Brief);
      setSelected((json.data.brief as Brief).recommendations.filter((r) => r.executable).map((r) => r.action));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Brief failed');
    } finally {
      setLoading(false);
    }
  }, [articleId, open]);

  useEffect(() => { load(); }, [load]);

  const toggle = (action: string) => {
    setSelected((s) => (s.includes(action) ? s.filter((a) => a !== action) : [...s, action]));
  };

  const apply = async () => {
    if (!articleId || selected.length === 0) return;
    setApplying(true);
    setResult(null);
    try {
      const items = (brief?.recommendations ?? [])
        .filter((r) => selected.includes(r.action))
        .map((r) => ({ action: r.action }));
      const res = await fetch('/api/growth/recovery/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ opportunityId: opportunityId ?? undefined, articleId, items }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Apply failed');
      const d = json.data as { applied: Array<{ action: string }>; failed: Array<{ action: string; error: string }>; manual: string[]; version: number | null };
      const parts = [
        d.applied.length > 0 ? `Applied: ${d.applied.map((a) => a.action).join(', ')} (version ${d.version ?? 'snapshot'})` : null,
        d.failed.length > 0 ? `Failed: ${d.failed.map((f) => `${f.action} (${f.error})`).join(', ')}` : null,
        d.manual.length > 0 ? `Manual checklist: ${d.manual.join(', ')}` : null,
      ].filter(Boolean);
      setResult(parts.join(' · ') || 'Nothing applied.');
    } catch (err) {
      setResult(err instanceof Error ? err.message : 'Apply failed');
    } finally {
      setApplying(false);
    }
  };

  const doMeasure = async () => {
    if (!opportunityId) return;
    setMeasuring(true);
    try {
      const res = await fetch(`/api/growth/recovery/measure?opportunityId=${encodeURIComponent(opportunityId)}`);
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Measure failed');
      setMeasure(json.data as { metrics: MeasureMetric[]; warnings: string[]; appliedAt: string; windowDays: number });
    } catch (err) {
      setResult(err instanceof Error ? err.message : 'Measure failed');
    } finally {
      setMeasuring(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wrench className="size-4" /> Recovery brief{articleTitle ? ` — ${articleTitle.slice(0, 50)}` : ''}
          </DialogTitle>
        </DialogHeader>
        {loading ? (
          <div className="h-40 animate-pulse rounded-2xl border border-border bg-card/40" />
        ) : error || !brief ? (
          <p className="p-4 text-sm text-red-400">{error ?? 'No brief available.'}</p>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="text-[10px] uppercase">{brief.priority} priority</Badge>
              {brief.warnings.map((w, i) => (
                <span key={i} className="text-[11px] text-amber-400">{w}</span>
              ))}
            </div>
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Evidence (measured)</p>
              <div className="space-y-1.5">
                {brief.evidence.map((e, i) => (
                  <div key={i} className="flex flex-col gap-0.5 rounded-xl border border-border/60 p-3 text-xs sm:flex-row sm:items-center">
                    <span className="font-medium sm:w-40 sm:shrink-0">{e.label}</span>
                    <span className="tabular-nums text-muted-foreground">{e.before} → {e.after}{e.change ? ` (${e.change})` : ''}</span>
                    <span className="text-[10px] text-muted-foreground sm:ml-auto">{e.source}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Recommended changes</p>
              <div className="space-y-1.5">
                {brief.recommendations.map((r) => (
                  <label key={r.action} className={cn('flex cursor-pointer items-start gap-3 rounded-xl border p-3', r.executable ? 'border-border/60' : 'border-dashed border-border/40 opacity-80')}>
                    <Checkbox
                      checked={selected.includes(r.action)}
                      onCheckedChange={() => r.executable && toggle(r.action)}
                      disabled={!r.executable}
                      className="mt-0.5"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2 text-xs font-medium">
                        {r.title}
                        <Badge variant={r.executable ? 'secondary' : 'outline'} className="text-[9px]">{ACTION_LABEL[r.action] ?? (r.executable ? 'Auto-apply' : 'Manual edit')}</Badge>
                      </span>
                      <span className="mt-0.5 block text-[11px] text-muted-foreground">{r.detail}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={applying || selected.filter((a) => brief.recommendations.find((r) => r.action === a)?.executable).length === 0} onClick={apply}>
                {applying ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : null}
                Apply selected ({selected.filter((a) => brief.recommendations.find((r) => r.action === a)?.executable).length} auto)
              </Button>
              {opportunityId && (
                <Button size="sm" variant="outline" disabled={measuring} onClick={doMeasure}>
                  {measuring ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : <History className="mr-1 size-3.5" />}
                  Measure after recovery
                </Button>
              )}
            </div>
            {result && <p className="text-xs text-muted-foreground">{result}</p>}
            {measure && (
              <div className="space-y-1.5 rounded-xl border border-border/60 p-3">
                <p className="text-[11px] font-semibold">After recovery (applied {measure.appliedAt.slice(0, 10)}, {measure.windowDays}d windows)</p>
                {measure.metrics.map((m, i) => (
                  <div key={i} className="flex flex-col gap-0.5 text-xs sm:flex-row sm:items-center">
                    <span className="font-medium sm:w-36 sm:shrink-0">{m.label}</span>
                    <span className="tabular-nums text-muted-foreground">{m.before} → {m.after}{m.changePct !== null ? ` (${m.changePct >= 0 ? '+' : ''}${m.changePct.toFixed(1)}%)` : ' (insufficient data)'}</span>
                    <span className="text-[10px] text-muted-foreground sm:ml-auto">{m.basedOn}</span>
                  </div>
                ))}
                {measure.warnings.map((w, i) => <p key={i} className="text-[11px] text-amber-700 dark:text-amber-300">{w}</p>)}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
