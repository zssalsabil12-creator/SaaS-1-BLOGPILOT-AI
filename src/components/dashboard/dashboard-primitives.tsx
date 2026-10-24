'use client'

import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Loader2, Newspaper, ArrowRight, AlertTriangle, ChevronRight } from 'lucide-react'
import { motion } from 'framer-motion'
import { ProvenanceMark, type Provenance } from './assay-primitives'

/* ══════════════════════════════════════════════════════════════════════════
   SHARED WORKSPACE PRIMITIVES — THE ASSAY OFFICE

   Every authenticated surface is assembled from these, so they carry the
   world: paper ground, ruled structure, figures in the measuring voice, and
   no radius on anything that holds content. Corners are spent on controls.

   Two conventions run through the whole file and are worth stating once:

   1. Content surfaces are SQUARE. A metric, a ledger row, an opportunity, an
      error banner: all square. If a page needs a rounded card to look
      finished, the composition is wrong, not the radius.
   2. Numbers are set in IBM Plex Mono with tabular figures. This product is
      about counts, and a column of proportional digits does not line up — the
      reader ends up comparing glyph widths instead of magnitudes.
   ══════════════════════════════════════════════════════════════════════════ */

/* ── Masthead ─────────────────────────────────────────────────────────────
   A sheet's nameplate: what this page is, then what it says. The title is
   the hero and carries the page's weight on its own — a serif at display
   scale, set tight. The dateline above it is STRUCTURAL (it dates and signs
   the sheet, the way a masthead does), not a decorative eyebrow sitting on
   the title's shoulder.

   `kicker` is kept because 26 call sites pass it, but it is rendered as part
   of the masthead rule rather than as a label announcing the heading below. */
export function PageHeader({
  title,
  description,
  icon: Icon,
  action,
  kicker,
}: {
  title: string
  description?: string
  icon?: React.ComponentType<{ className?: string }>
  action?: React.ReactNode
  kicker?: string
}) {
  return (
    <div className="masthead-rule">
      {kicker && (
        <div className="dateline mb-3">
          <p className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-brand">
            {Icon && <Icon className="size-3.5" aria-hidden />}
            {kicker}
          </p>
        </div>
      )}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-[30px] font-semibold leading-[1.06] tracking-[-0.02em] text-foreground text-balance sm:text-[38px]">
            {title}
          </h1>
          {description && <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
    </div>
  )
}

/* ── Stat figure ──────────────────────────────────────────────────────────
   A ruled entry on the sheet, not a tile. The rule at the top is the line
   this observation was written under; the short forest tick above it is the
   assay mark for the figure itself.

   `trend` is a square chip, not a pill. Rounded-full here read as a
   notification badge, and a KPI is not a notification. */
export function StatCard({
  label,
  value,
  sublabel,
  icon: Icon,
  trend,
  accent = 'stamp',
  provenance,
}: {
  label: string
  value: string | number
  sublabel?: string
  icon: React.ComponentType<{ className?: string }>
  trend?: string
  accent?: 'stamp' | 'slate' | 'assay'
  provenance?: Provenance
}) {
  const accentMap: Record<string, string> = {
    stamp: 'text-brand',
    slate: 'text-foreground',
    assay: 'text-brand-2',
  }
  const trendPositive = trend ? /^[+↗↑]|up/i.test(trend.trim()) : false
  const trendNegative = trend ? /^[-↘↓]|down/i.test(trend.trim()) : false
  return (
    <div className="metric-card group relative">
      <div className="flex items-start justify-between gap-3">
        <div className={cn('metric-icon shrink-0', accentMap[accent])}>
          <Icon className="size-4" aria-hidden />
        </div>
        {trend && (
          <span
            className={cn(
              'inline-flex shrink-0 items-center border px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums',
              trendPositive && 'border-emerald-700/25 bg-emerald-800/8 text-emerald-800',
              trendNegative && 'border-destructive/25 bg-destructive/8 text-destructive',
              !trendPositive && !trendNegative && 'border-border bg-muted text-muted-foreground',
            )}
          >
            {trend}
          </span>
        )}
      </div>
      <div className="mt-3">
        <p className="metric-value">{value}</p>
        <div className="mt-1.5 flex items-baseline justify-between gap-2">
          <p className="metric-label">{label}</p>
          {provenance && <ProvenanceMark kind={provenance} />}
        </div>
        {sublabel && <p className="mt-1 text-[11px] text-muted-foreground">{sublabel}</p>}
      </div>
    </div>
  )
}

/* ── Open section ───────────────────────────────────────────────────────
   A ruled heading with content directly on the desk beneath it. No card:
   a card would put a second surface between the reader and the data for no
   boundary that means anything. Cards survive in this system only where a
   boundary carries real meaning — a dialog, a canvas being edited, the lead
   order. */
export function SectionCard({
  title,
  description,
  icon: Icon,
  action,
  children,
  className,
}: {
  title?: string
  description?: string
  icon?: React.ComponentType<{ className?: string }>
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <section className={cn(className)}>
      {(title || action) && (
        <div className="section-header mb-4">
          <div className="flex items-baseline gap-2.5 min-w-0">
            {Icon && <Icon className="size-3.5 shrink-0 translate-y-0.5 text-brand" aria-hidden />}
            <div className="min-w-0">
              {title && <h3 className="section-title truncate">{title}</h3>}
              {description && <p className="text-xs text-muted-foreground mt-0.5 hidden sm:block">{description}</p>}
            </div>
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      {children}
    </section>
  )
}

/* ── Loading ──────────────────────────────────────────────────────────────
   A sheet being weighed. Square, on the paper ground, so a loading state
   never changes the layout it replaces — layout shift on a dashboard is a
   worse failure than a spinner. */
export function CardSkeleton({ className }: { className?: string }) {
  return <div className={cn('bp-shimmer rounded-[10px] border border-border/70', className)} />
}
export function StatSkeleton() {
  return (
    <div className="bp-shimmer rounded-[10px] border border-border/70 px-5 py-5" aria-hidden>
      <div className="bp-shimmer h-8 w-8 rounded-[6px]" />
      <div className="bp-shimmer mt-4 h-7 w-2/3 rounded-sm" />
      <div className="bp-shimmer mt-2 h-3 w-1/3 rounded-sm" />
    </div>
  )
}
export function ChartSkeleton() {
  return <div className="bp-shimmer flex h-[300px] items-center justify-center rounded-[10px] border border-border/70"><Loader2 className="size-6 animate-spin text-muted-foreground/40" /></div>
}
export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="border-t border-border" aria-hidden>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="border-b border-border py-4">
          <div className="bp-shimmer h-4 w-3/4 rounded-sm" style={{ ['--shimmer-delay' as string]: `${i * 120}ms` }} />
          <div className="bp-shimmer mt-2 h-3 w-1/2 rounded-sm" style={{ ['--shimmer-delay' as string]: `${i * 120 + 60}ms` }} />
        </div>
      ))}
    </div>
  )
}

/* ── Empty / Error ───────────────────────────────────────────────────────
   An empty assay sheet is a real document state, so it is drawn as one: a
   ruled specimen frame with a dashed opening where the sample would be
   filed, not a centered icon floating in space. That also gives the state a
   shape to keep while data loads, which kills the layout shift.

   `hint` carries the recovery — what to do next — and `actionLabel` names the
   action rather than saying "Click here". */
export function EmptyState({
  icon: Icon = Newspaper,
  title,
  description,
  actionLabel,
  onAction,
  hint,
}: {
  icon?: React.ComponentType<{ className?: string }>
  title: string
  description: string
  actionLabel?: string
  onAction?: () => void
  hint?: string
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
      className="flex flex-col items-center border border-dashed border-border px-6 py-14 text-center"
    >
      <div className="mb-4 flex size-11 items-center justify-center border border-border bg-muted">
        <Icon className="size-5 text-muted-foreground" aria-hidden />
      </div>
      <h3 className="font-display text-lg font-semibold tracking-[-0.015em] text-foreground">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">{description}</p>
      {hint && <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground/80">{hint}</p>}
      {actionLabel && onAction && (
        <Button onClick={onAction} className="btn-brand mt-6">
          {actionLabel} <ArrowRight className="ml-2 size-4" aria-hidden />
        </Button>
      )}
    </motion.div>
  )
}

/* ── Error ───────────────────────────────────────────────────────────────
   Names the problem AND the recovery, in that order. Square, on the
   destructive hue at low alpha — an error banner is a notice filed on the
   sheet, not a modal. */
export function InlineError({
  message,
  onRetry,
}: {
  message: string
  onRetry?: () => void
}) {
  return (
    <div className="flex items-center gap-3 border border-destructive/30 bg-destructive/8 px-4 py-3 text-sm text-destructive">
      <AlertTriangle className="size-4 shrink-0" aria-hidden />
      <span className="flex-1 min-w-0">{message}</span>
      {onRetry && (
        <Button size="sm" variant="ghost" onClick={onRetry} className="shrink-0 text-destructive hover:bg-destructive/10">
          Retry
        </Button>
      )}
    </div>
  )
}

export function InlineNotice({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'success' | 'warning'
  children: React.ReactNode
}) {
  const toneCls =
    tone === 'success'
      ? 'border-emerald-700/25 bg-emerald-800/8 text-emerald-800'
      : tone === 'warning'
        ? 'border-brand-2/30 bg-brand-2/8 text-brand-3'
        : 'border-border bg-muted text-foreground'
  return <div className={cn('flex items-start gap-2 border px-3 py-2.5 text-xs leading-relaxed', toneCls)}>{children}</div>
}

/* ── Toolbar ─────────────────────────────────────────────────────────── */
export function Toolbar({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return <div className={cn('flex flex-col gap-3 sm:flex-row sm:items-center', className)}>{children}</div>
}

/* ── Upgrade nudge ───────────────────────────────────────────────────────
   Filed on the sheet as a note, with the stamp-ink tile marking it as the
   one thing here that changes what you can do. */
export function ProNudge({ onUpgrade }: { onUpgrade: () => void }) {
  return (
    <div className="border border-border bg-card p-4 flex items-center gap-4">
      <div className="size-9 flex items-center justify-center shrink-0 bg-brand">
        <Newspaper className="size-4 text-primary-foreground" aria-hidden />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-foreground">Unlock the full growth engine</p>
        <p className="text-xs text-muted-foreground">Unlimited generations, Autopilot, and full SERP intelligence.</p>
      </div>
      <Button onClick={onUpgrade} size="sm" className="btn-brand shrink-0">
        Upgrade <ArrowRight className="ml-1 size-3.5" aria-hidden />
      </Button>
    </div>
  )
}

/* ── Transformation rail ─────────────────────────────────────────────────
   The closed loop, as a strip of ruled stages: DATA → INTELLIGENCE → ACTION
   → RETURN. Current stage is a solid stamp-ink chip, completed stages keep
   stamp ink as text, future stages recede. The rail scrolls horizontally on
   narrow screens rather than wrapping, because a wrapped rail loses the
   sense of a single continuous cycle. */

const LOOP_STEPS = [
  { id: 'discover', label: 'Discover', phase: 'Data' },
  { id: 'analyze', label: 'Analyze', phase: 'Data' },
  { id: 'decide', label: 'Decide', phase: 'Intelligence' },
  { id: 'create', label: 'Create', phase: 'Action' },
  { id: 'optimize', label: 'Optimize', phase: 'Action' },
  { id: 'monetize', label: 'Monetize', phase: 'Action' },
  { id: 'publish', label: 'Publish', phase: 'Action' },
  { id: 'measure', label: 'Measure', phase: 'Return' },
  { id: 'learn', label: 'Learn', phase: 'Return' },
  { id: 'grow', label: 'Grow', phase: 'Return' },
] as const;

export type LoopStepId = typeof LOOP_STEPS[number]['id'];

export function IntelligenceLoopBreadCrumb({ activeStep }: { activeStep: LoopStepId }) {
  const activeIdx = LOOP_STEPS.findIndex((s) => s.id === activeStep);
  const annotated = LOOP_STEPS.map((step, i) => ({
    ...step,
    index: i,
    showPhase: i === 0 || LOOP_STEPS[i - 1].phase !== step.phase,
  }));
  return (
    <div className="loop-rail flex items-stretch gap-1 overflow-x-auto whitespace-nowrap py-1" role="navigation" aria-label="Intelligence loop progress">
      {annotated.map((step) => {
        const i = step.index;
        const isActive = i === activeIdx;
        const isCompleted = i < activeIdx;
        return (
          <span key={step.id} className="flex items-center gap-1">
            {step.showPhase && (
              <span className="loop-phase mr-1 hidden border-b-2 border-brand/40 pb-0.5 md:inline" aria-hidden>
                {step.phase}
              </span>
            )}
            <span className={cn(
              'px-2 py-1 font-mono text-[11px] font-medium tabular-nums',
              isActive && 'bg-brand font-semibold text-primary-foreground',
              !isActive && isCompleted && 'text-brand',
              !isActive && !isCompleted && 'text-muted-foreground',
            )} aria-current={isActive ? 'step' : undefined}>
              <span className="loop-step-num" aria-hidden>{String(i + 1).padStart(2, '0')}</span>
              {step.label}
            </span>
            {i < LOOP_STEPS.length - 1 && (
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/45" aria-hidden />
            )}
          </span>
        );
      })}
    </div>
  )
}

/* ── Metric ───────────────────────────────────────────────────────────────
   The shared figure. `provenance` is the one field that makes this product
   honest: it declares whether the number came from a source of record or was
   inferred by a model. Show it wherever a figure can be mistaken for a fact. */
export function MetricCard({
  icon: Icon,
  label,
  value,
  trust,
  highlight,
  provenance,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  value: string | number
  trust?: string
  highlight?: boolean
  provenance?: Provenance
  onClick?: () => void
}) {
  return (
    <div
      className={cn(
        'metric-card',
        onClick && 'cursor-pointer',
        highlight && 'border-brand/30',
      )}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } } : undefined}
    >
      <div className="flex items-start justify-between">
        <div className="metric-icon">
          <Icon className="size-4" aria-hidden />
        </div>
        {provenance && <ProvenanceMark kind={provenance} />}
      </div>
      <div className="mt-3">
        <p className="metric-value">{value}</p>
        <p className="metric-label">{label}</p>
        {trust && <p className="metric-trust">{trust}</p>}
      </div>
    </div>
  )
}

/* ── Time-of-day greeting ─────────────────────────────────────────────── */

/* DEPRECATED legacy greeting helper.
 *
 * The hydration-safe replacement lives in '@/hooks/use-hydration-safe-time'
 * as `useTimeGreeting` (a real hook: satisfies rules-of-hooks, deterministic
 * server snapshot, live value after hydration). The old implementation read
 * `new Date().getHours()` in the render body — an impure render that caused
 * hydration mismatches. This stub is pure so legacy call sites keep compiling
 * until they migrate; new code MUST use `useTimeGreeting` instead.
 */
export function greeting(fallback = 'Welcome'): string {
  return fallback;
}

/* ── Sparkline ──────────────────────────────────────────────────────────── */

/**
 * Sparkline — the small observed trend that turns a bare figure into a
 * reading. It draws ONLY what the API observed: an empty series renders
 * nothing rather than a decorative squiggle.
 *
 * The path is built once from the series; the stroke is drawn with the
 * accent, and the last point is marked with a solid dot.
 */
export function Sparkline({
  values,
  width = 108,
  height = 28,
  stroke = 'currentColor',
  fill = false,
  className,
}: {
  values: number[];
  width?: number;
  height?: number;
  stroke?: string;
  fill?: boolean;
  className?: string;
}) {
  const points = values.filter((v) => Number.isFinite(v));
  if (points.length < 2) return null;

  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const pad = 2;
  const step = (width - pad * 2) / (points.length - 1);

  const coords = points.map((v, i) => {
    const x = pad + i * step;
    const y = height - pad - ((v - min) / span) * (height - pad * 2);
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });

  const line = `M${coords.join('L')}`;
  const area = `${line}L${(width - pad).toFixed(2)},${height}L${pad},${height}Z`;
  const last = coords[coords.length - 1].split(',');

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      aria-hidden
      focusable="false"
    >
      {fill ? <path d={area} fill={stroke} opacity={0.1} /> : null}
      <path d={line} fill="none" stroke={stroke} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r={2.4} fill={stroke} />
    </svg>
  );
}