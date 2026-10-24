'use client';

import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Loader2, Play } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { PersistedOpportunity } from '@/lib/growth/opportunity-store';
import { SNOOZE_PRESETS, DISMISS_REASONS, type SnoozePreset } from '@/lib/growth/lifecycle';

interface Props {
  opportunity: PersistedOpportunity | null;
  onClose: () => void;
  onPrimary: (o: PersistedOpportunity) => void;
  onAction: (o: PersistedOpportunity, body: Record<string, string>) => Promise<void>;
  busyId: string | null;
}

const PRESET_LABEL: Record<SnoozePreset, string> = {
  'later-today': 'Later today',
  tomorrow: 'Tomorrow',
  'in-3-days': 'In 3 days',
  'next-week': 'Next week',
};

const REASON_LABEL: Record<string, string> = {
  'not-relevant': 'Not relevant',
  'already-handled': 'Already handled',
  'too-difficult': 'Too difficult',
  'not-now': 'Not now',
  incorrect: 'Incorrect',
  other: 'Other',
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{title}</p>
      <div className="text-xs leading-relaxed text-muted-foreground">{children}</div>
    </div>
  );
}

export function OpportunityDetailDrawer({ opportunity: o, onClose, onPrimary, onAction, busyId }: Props) {
  const [preset, setPreset] = useState<SnoozePreset>('tomorrow');
  const [reason, setReason] = useState<string>('');
  const busy = o !== null && busyId === o.id;
  const actionable = o !== null && (o.status === 'NEW' || o.status === 'SEEN' || o.status === 'SNOOZED' || o.status === 'IN_PROGRESS');

  return (
    <Sheet open={o !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        {o && (
          <div className="space-y-5">
            <SheetHeader className="text-left">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary" className="text-[10px] capitalize">{o.category.replace('-', ' ')}</Badge>
                <Badge variant="secondary" className="text-[10px] uppercase">{o.priority} · {o.priorityScore}</Badge>
                <Badge variant="secondary" className="text-[10px] uppercase">{o.status.replace('_', ' ')}</Badge>
                {o.isEstimate && <span className="text-[10px] text-muted-foreground">estimate</span>}
              </div>
              <SheetTitle className="mt-2 text-base leading-snug">{o.title}</SheetTitle>
            </SheetHeader>

            {/* grid layout intentionally mirrors the WHAT/WHY/EVIDENCE spec */}
            <Section title="What"> {o.recommendedAction} </Section>
            <Section title="Why this exists"> {o.explanation} </Section>
            {Object.keys(o.supportingData).length > 0 && (
              <Section title="Evidence">
                <ul className="space-y-0.5">
                  {Object.entries(o.supportingData).map(([k, v]) => (
                    <li key={k} className="flex justify-between gap-3">
                      <span className="capitalize">{k.replace(/([A-Z])/g, ' $1')}</span>
                      <span className="text-right font-medium text-foreground/80">{String(v)}</span>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
            <Section title="Impact · Confidence · Effort">
              <span className="tabular-nums">Impact {o.impact}</span>
              {' · '}
              <span className="capitalize">{o.confidence} confidence</span>
              {' · '}
              <span className="capitalize">{o.effort} effort</span>
              <details className="mt-1">
                <summary className="cursor-pointer text-[11px] text-muted-foreground">Why this score?</summary>
                <div className="mt-1 space-y-0.5 border-l border-border/60 pl-3">
                  {o.factors.map((f) => (
                    <div key={f.name} className="flex justify-between gap-3 text-[10px]">
                      <span>{f.name}</span><span className="tabular-nums">{f.value}/{f.max}</span>
                    </div>
                  ))}
                </div>
              </details>
            </Section>
            <Section title="Action">
              <Button size="sm" className="mt-1" disabled={busy} onClick={() => onPrimary(o)}>
                <Play className="mr-1 size-3.5" /> {o.actionLabel}
              </Button>
            </Section>

            {actionable && (
              <div className="space-y-3 border-t border-border/60 pt-4">
                <div className="flex flex-wrap gap-2">
                  {o.status !== 'IN_PROGRESS' && (
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => onAction(o, { action: 'start' })}>
                      Start
                    </Button>
                  )}
                  {o.status === 'IN_PROGRESS' && (
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => onAction(o, { action: 'complete' })}>
                      Mark complete
                    </Button>
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  <p className="text-[11px] font-medium">Snooze</p>
                  <div className="flex gap-2">
                    <Select value={preset} onValueChange={(v) => setPreset(v as SnoozePreset)}>
                      <SelectTrigger className="flex-1"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {SNOOZE_PRESETS.map((p) => <SelectItem key={p} value={p}>{PRESET_LABEL[p]}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => onAction(o, { action: 'snooze', snoozePreset: preset })}>
                      {busy ? <Loader2 className="size-3.5 animate-spin" /> : 'Later'}
                    </Button>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <p className="text-[11px] font-medium">Dismiss <span className="font-normal text-muted-foreground">(reason optional)</span></p>
                  <div className="flex gap-2">
                    <Select value={reason} onValueChange={setReason}>
                      <SelectTrigger className={cn('flex-1', !reason && 'text-muted-foreground')}><SelectValue placeholder="No reason" /></SelectTrigger>
                      <SelectContent>
                        {DISMISS_REASONS.map((r) => <SelectItem key={r} value={r}>{REASON_LABEL[r]}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Button size="sm" variant="ghost" className="text-muted-foreground" disabled={busy} onClick={() => onAction(o, reason ? { action: 'dismiss', reason } : { action: 'dismiss' })}>
                      Dismiss
                    </Button>
                  </div>
                </div>
                {o.snoozedUntil && <p className="text-[11px] text-muted-foreground">Snoozed until {new Date(o.snoozedUntil).toLocaleString()}</p>}
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
