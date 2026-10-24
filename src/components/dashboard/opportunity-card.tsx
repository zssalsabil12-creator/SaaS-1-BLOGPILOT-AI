'use client';

/**
 * Premium reusable opportunity card — calm, scannable, action-oriented.
 * One glance answers: category · why it matters · evidence ·
 * impact / confidence / effort · recommended action.
 * Details open in a drawer (handled by callers); card never dead-ends.
 */

import { Button } from '@/components/ui/button';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface OpportunityCardData {
  id: string;
  title: string;
  category: string;
  priority: string;
  priorityScore: number;
  impact: number;
  confidence: string;
  effort: string;
  explanation: string;
  actionLabel: string;
  status?: string;
  isEstimate?: boolean;
  factors?: Array<{ name: string; value: number; max: number }>;
}

export function categoryBadgeClass(category: string): string {
  // Calm system: single slate treatment on a card-white surface so
  // small badge text keeps ≥4.5:1 contrast. Priority is communicated
  // by the rail + score, not rainbow badges.
  void category;
  return 'bg-background text-muted-foreground border-border';
}

function priorityTone(priority: string): { label: string; dot: string } {
  const p = priority.toLowerCase();
  if (p.includes('high') || p.includes('critical') || p.includes('urgent')) {
    return { label: priority, dot: 'bg-brand' };
  }
  if (p.includes('medium')) {
    return { label: priority, dot: 'bg-amber-500' };
  }
  return { label: priority, dot: 'bg-muted-foreground/50' };
}

export function OpportunityCard({
  opp,
  rank,
  busy,
  onPrimary,
  onSnooze,
  onDismiss,
  onComplete,
  onOpenDetails,
}: {
  opp: OpportunityCardData;
  rank?: number;
  busy?: boolean;
  onPrimary: () => void;
  onSnooze?: () => void;
  onDismiss?: () => void;
  /** Board flow: mark complete (IN_PROGRESS). Shown as an outline "Done". */
  onComplete?: () => void;
  /** Board flow: open the detail drawer. Renders the value score + title as buttons. */
  onOpenDetails?: () => void;
}) {
  const topFactors = (opp.factors ?? []).slice(0, 2);
  const tone = priorityTone(opp.priority);
  const isHigh = tone.dot === 'bg-brand';
  const showStatus = !!opp.status && opp.status !== 'NEW' && opp.status !== 'SEEN';

  return (
    <article
      className={cn(
        'opp-card focus-within:border-foreground/30',
        isHigh ? 'opp-rail-high' : 'opp-rail-normal',
      )}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="flex shrink-0 items-baseline gap-2.5 sm:w-20 sm:flex-col sm:gap-0.5">
          {typeof rank === 'number' && (
            <span className="ledger-index !min-w-0" aria-hidden>
              {String(rank).padStart(2, '0')}
            </span>
          )}
          {onOpenDetails ? (
            <button
              onClick={onOpenDetails}
              title="Open details"
              aria-label={`Open details for ${opp.title}`}
              className="flex items-baseline gap-1.5 rounded px-0.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="font-display text-[26px] font-bold leading-none tracking-tight text-foreground">{opp.priorityScore}</span>
              <span className="font-mono text-[9px] font-medium uppercase tracking-[0.12em] text-muted-foreground">value</span>
            </button>
          ) : (
            <span className="font-display text-[26px] font-bold leading-none tracking-tight text-foreground" aria-label={`Value score ${opp.priorityScore}`}>
              {opp.priorityScore}
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] text-foreground">
              <span className={cn('size-1.5 rounded-full', tone.dot)} aria-hidden />
              {tone.label}
            </span>
            <span className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-muted-foreground">
              {opp.category.replace('-', ' ')}
            </span>
            {showStatus && (
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                · {opp.status!.replace('_', ' ')}
              </span>
            )}
            {opp.isEstimate && (
              <span
                className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground"
                title="Impact uses estimated ranges from your workspace data"
              >
                · estimated
              </span>
            )}
            {opp.category === 'ai-visibility' && (
              <span
                className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground"
                title="Structural signal — not observed AI citations"
              >
                · readiness signal
              </span>
            )}
          </div>
          {onOpenDetails ? (
            <button
              onClick={onOpenDetails}
              className="mt-1.5 block w-full text-left font-display text-[17px] font-bold leading-snug tracking-tight text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {opp.title}
            </button>
          ) : (
            <p className="mt-1.5 font-display text-[17px] font-bold leading-snug tracking-tight text-foreground">
              {opp.title}
            </p>
          )}
          <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">
            {opp.explanation}
          </p>
          <dl className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <dt className="font-medium uppercase tracking-[0.1em]">Impact</dt>
              <dd className="tnum font-semibold text-foreground">{opp.impact}</dd>
            </div>
            <div className="flex items-center gap-1.5">
              <dt className="font-medium uppercase tracking-[0.1em]">Confidence</dt>
              <dd className="font-semibold capitalize text-foreground">{opp.confidence}</dd>
            </div>
            <div className="flex items-center gap-1.5">
              <dt className="font-medium uppercase tracking-[0.1em]">Effort</dt>
              <dd className="font-semibold capitalize text-foreground">{opp.effort}</dd>
            </div>
          </dl>
          {topFactors.length > 0 && (
            <p className="mt-1.5 truncate text-[11px] text-muted-foreground">
              Evidence: {topFactors.map((f) => `${f.name} ${f.value}/${f.max}`).join(' · ')}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:max-w-[190px] sm:flex-col sm:items-stretch">
          <Button
            size="sm"
            disabled={busy}
            onClick={onPrimary}
            className={cn('btn-brand rounded-md font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring')}
          >
            {opp.actionLabel} <ArrowRight className="ml-1 size-3.5" aria-hidden />
          </Button>
          {(onSnooze || onDismiss || onComplete) && (
            <div className="flex gap-2 sm:justify-end">
              {onComplete && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={onComplete}
                  className="rounded-md"
                >
                  Done
                </Button>
              )}
              {onSnooze && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={onSnooze}
                  className="rounded-md"
                >
                  Later
                </Button>
              )}
              {onDismiss && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="rounded-md text-muted-foreground"
                  disabled={busy}
                  onClick={onDismiss}
                >
                  Dismiss
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
