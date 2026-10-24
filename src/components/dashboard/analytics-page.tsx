'use client'
import { useEffect, useState, useCallback, useRef } from 'react'
import { useTimeGreeting } from '@/hooks/use-hydration-safe-time'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { PieChart, Pie, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, Legend, BarChart, Bar } from 'recharts'
import {
  TrendingUp, Globe, BarChart3, Coins, Sparkles, AlertTriangle,
  Activity, ExternalLink, CheckCircle2, XCircle, Clock, Zap, Link2, Wrench,
  ArrowRight, RefreshCw, ShieldAlert, Gauge, MousePointerClick, Send, FileWarning,
  Target, Search, Wallet, ShieldCheck, PlugZap, LayoutGrid, Newspaper, History,
} from 'lucide-react'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { useAppStore } from '@/lib/store'
import { cn } from '@/lib/utils'
import { PageHeader, StatCard, SectionCard, EmptyState, InlineError } from './dashboard-primitives'

/* ───────────────────────── Type definitions ───────────────────────── */

interface SiteOverview {
  id: string; name: string; url: string; platform: string; isActive: boolean;
  lastSyncAt: string | null; seoHealth: number | null; scoredCount: number;
  lastPublishedAt: string | null; lastPublishedTitle: string | null;
  totalArticles: number; publishedArticles: number; daysSinceLastPublish: number | null; gscProperty: string | null;
}

interface Monetization {
  connected: boolean;
  clicks30d: number; clicksTotal: number; trackedLinks: number; unsafeLinks: number;
  topArticles: { articleId: string | null; title: string; clicks30d: number }[];
}

interface OverviewData {
  ok: boolean; fetchedAt: string;
  summary: {
    userName: string | null;
    activeSites: number; totalSites: number; generatedArticles: number; publishedArticles: number;
    requiresAttentionCount: number; avgSeo: number; scoredCount: number;
    credits: number; totalCreditsUsed: number; affiliateClicks30d: number; pendingApprovals: number;
  };
  sites: SiteOverview[];
  articleAnalytics: {
    articleCount: number;
    statusCounts: { DRAFT: number; PUBLISHED: number; SCHEDULED: number };
    avgSeo: number | null; scoredCount: number;
    languages: { name: string; value: number }[];
    monthly: { month: string; articles: number; published: number; avgWords: number }[];
    best: { id: string; title: string; seoScore: number }[];
    worst: { id: string; title: string; seoScore: number }[];
    requiresAttention: { id: string; title: string; seoScore: number | null; updatedAt: string }[];
  };
  aiUsage: {
    operations: number; outputChars: number; creditsConsumed: number; durationMs: number; failed: number;
    byModel: { model: string; operations: number; outputChars: number; credits: number }[];
    recent: { id: string; operation: string; model: string | null; success: boolean; creditsCharged: number; outputChars: number; durationMs: number; createdAt: string; errorCode: string | null }[];
  };
  activity: {
    pendingCount: number;
    activities: { id: string; agent: string; action: string; status: string; targetLabel: string | null; reason: string | null; error: string | null; createdAt: string }[];
  };
  integrationHealth: { id: string; label: string; status: string; detail: string }[];
  gsc: {
    connected: boolean; reason?: string; error?: string; totalSitesBound: number;
    site: { id: string; name: string; url: string; gscProperty: string } | null;
    period: { startDate: string; endDate: string } | null; comparisonPeriod: { startDate: string; endDate: string } | null;
    totals: {
      current: { clicks: number; impressions: number; ctr: number; position: number };
      previous: { clicks: number; impressions: number; ctr: number; position: number };
    } | null;
    topPages: { key: string; clicks: number; impressions: number; ctr: number; position: number }[];
    topQueries: { key: string; clicks: number; impressions: number; ctr: number; position: number }[];
  };
  monetization: Monetization;
  actions: { id: string; severity: 'high' | 'medium' | 'low'; type: string; title: string; description: string; cta: string; href: string }[];
  insights: { id: string; tone: 'info' | 'warning' | 'success'; title: string; detail: string; href?: string }[];
}

const COLORS = ['#1D4B37', '#1D4B37', '#C98A2E', '#2F6B4C', '#1F6B43', '#B03A46']
const TOOLTIP_STYLE = {
  backgroundColor: 'rgb(11 18 36)', border: '1px solid rgb(30 41 66)',
  borderRadius: '12px', color: '#E7EDE8', fontSize: '12px',
} as const

const RANGES = [
  { label: '7D', days: 7 },
  { label: '30D', days: 30 },
  { label: '90D', days: 90 },
]
const RANGE_KEY = 'bp_dash_range'

/* ── Small presentational helpers ── */

function fmtNum(n: number): string {
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M'
  if (n >= 1000) return (n / 1000).toFixed(1) + 'K'
  return String(n)
}
function fmtTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d)
}
function freshness(fetchedAt: string): string {
  const diff = Date.now() - new Date(fetchedAt).getTime()
  const m = Math.max(0, Math.floor(diff / 60000))
  return m < 1 ? 'Live' : `${Math.floor(m / 60)}h ${m % 60}m ago`
}
// Legacy impure greeting removed — hydration mismatch hazard. Use the
// hydration-safe `useTimeGreeting` hook from '@/hooks/use-hydration-safe-time'.

const severityColor: Record<string, string> = {
  high: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  medium: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  low: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
}
const statusColor: Record<string, string> = {
  healthy: 'text-emerald-400', connected: 'text-emerald-400', configured: 'text-cyan-400',
  degraded: 'text-amber-400', unavailable: 'text-rose-400', requires_reauthorization: 'text-rose-400',
  not_configured: 'text-muted-foreground',
}
const actionTypeIcon: Record<string, any> = {
  credits: Coins, content: FileWarning, publish: Send, site: Globe, integration: ShieldAlert,
}
const activityStatusIcon: Record<string, any> = {
  success: CheckCircle2, failed: XCircle, pending_approval: Clock, rejected: ShieldAlert,
}

/* ── Animated count (respects reduced motion) ── */
function useCountUp(target: number, duration = 900) {
  const reduced = useReducedMotion()
  const [val, setVal] = useState(0)
  useEffect(() => {
    let raf: number
    const start = performance.now()
    const tick = (now: number) => {
      const p = Math.min((now - start) / duration, 1)
      if (reduced) {
        setVal(target)
        return
      }
      const eased = 1 - Math.pow(1 - p, 3)
      setVal(Math.round(target * eased))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration, reduced])
  return val
}

/* ═══════════════════════ SECTION: Hero ═══════════════════════ */
function Hero({ summary, sites, pendingApprovals, credits, avgSeo, onGenerate, onNavigate }: {
  summary: OverviewData['summary']; sites: SiteOverview[]; pendingApprovals: number; credits: number; avgSeo: number;
  onGenerate: () => void; onNavigate: (t: string) => void;
}) {
  const activeSites = sites.filter((s) => s.isActive)
  const firstName = summary.userName?.split(' ')[0] || 'there'
  // Hydration-safe: deterministic 'Welcome' during SSR + hydration, real
  // time-of-day greeting only after mount.
  const greetingText = useTimeGreeting('Welcome')
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="relative overflow-hidden rounded-2xl border border-border/60 bg-gradient-to-br from-card/90 via-card/60 to-transparent p-6 sm:p-8"
    >
      <div className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-cyan-500/10 blur-3xl animate-drift" />
      <div className="pointer-events-none absolute -bottom-24 -left-16 size-72 rounded-full bg-violet-500/10 blur-3xl animate-drift-slow" />

      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-brand/80">
            <span className="inline-flex size-1.5 rounded-full bg-brand animate-pulse-glow" />
            {greetingText}, {firstName}
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl md:text-4xl tracking-display">
            <span className="animate-text-shimmer">Command Center</span>
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
            {activeSites.length > 0
              ? `Publishing across ${activeSites.length} active site${activeSites.length === 1 ? '' : 's'} · ${pendingApprovals > 0 ? `${pendingApprovals} approval${pendingApprovals === 1 ? '' : 's'} waiting · ` : ''}${credits} AI credits · ${avgSeo > 0 ? `avg SEO ${avgSeo}` : 'no scores yet'}.`
              : 'Connect your first site to unlock SEO intelligence, automation, and growth tracking.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button variant="outline" size="lg" className="rounded-xl gap-2 hover:border-cyan-400/40 transition-colors" onClick={() => onNavigate('connected-sites')}>
            <Globe className="size-4" /> Connect site
          </Button>
          <Button size="lg" className="rounded-xl gap-2 bg-brand text-primary-foreground hover:bg-brand/90 animate-cta-glow"
            onClick={onGenerate}>
            <motion.span animate={{ scale: [1, 1.2, 1] }} transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }} className="inline-flex">
              <Sparkles className="size-4" />
            </motion.span>
            Generate Article <ArrowRight className="size-4" />
          </Button>
        </div>
      </div>

      {/* Status context row */}
      <div className="relative mt-6 flex flex-wrap gap-2.5">
        {[
          { icon: Globe, label: 'Active sites', value: activeSites.length, accent: 'text-cyan-400' },
          { icon: Newspaper, label: 'Published', value: summary.publishedArticles, accent: 'text-violet-400' },
          { icon: Activity, label: 'Pending approvals', value: pendingApprovals, accent: pendingApprovals > 0 ? 'text-amber-400' : 'text-emerald-400' },
          { icon: Coins, label: 'Credits left', value: credits, accent: credits <= 5 ? 'text-amber-400' : 'text-emerald-400' },
        ].map((s) => (
          <div key={s.label} className="inline-flex items-center gap-2 rounded-xl border border-border/50 bg-card/40 px-3 py-2">
            <s.icon className={cn('size-4', s.accent)} />
            <span className="text-sm font-semibold text-foreground tabular-nums">{s.value}</span>
            <span className="text-xs text-muted-foreground">{s.label}</span>
          </div>
        ))}
      </div>
    </motion.section>
  )
}

/* ═══════════════════════ SECTION: KPI strip ═══════════════════════ */
function KpiSection({ summary, seoDelta, organicClicks, onNavigate }: {
  summary: OverviewData['summary'];
  seoDelta: { label: string; pct: number } | null;
  organicClicks: number;
  onNavigate: (t: string) => void;
}) {
  const kpis = [
    {
      icon: Coins, label: 'AI Credits', value: summary.credits,
      status: summary.credits <= 0 ? 'Exhausted' : summary.credits <= 5 ? 'Low' : 'Healthy',
      statusTone: summary.credits <= 5 ? 'text-amber-400' : 'text-emerald-400',
      detail: `${summary.totalCreditsUsed} used`,
      tab: 'billing',
    },
    {
      icon: Gauge, label: 'SEO Health', value: summary.avgSeo || 0,
      status: summary.scoredCount ? `${summary.scoredCount} scored` : 'No scores yet',
      statusTone: summary.avgSeo >= 70 ? 'text-emerald-400' : summary.avgSeo >= 50 ? 'text-amber-400' : 'text-sky-400',
      detail: summary.avgSeo ? 'avg across scored articles' : 'generate & score to unlock',
      tab: 'opportunities',
      suffix: summary.avgSeo ? '/100' : '',
    },
    {
      icon: Newspaper, label: 'Published Articles', value: summary.publishedArticles,
      status: 'Growth tracked live',
      statusTone: 'text-violet-400',
      detail: `${summary.publishedArticles} of ${summary.generatedArticles} in period`,
      tab: 'history',
    },
    {
      icon: MousePointerClick, label: 'Organic Clicks', value: organicClicks,
      status: seoDelta ? `${seoDelta.label} ${Math.abs(seoDelta.pct)}%` : summary.affiliateClicks30d > 0 ? 'Affiliate clicks' : 'No traffic yet',
      statusTone: seoDelta && seoDelta.pct < 0 ? 'text-rose-400' : 'text-emerald-400',
      detail: seoDelta ? 'vs previous period (GSC)' : `${summary.affiliateClicks30d} affiliate-driven clicks`,
      tab: 'analytics',
    },
  ]

  return (
    <div
      className={cn(
        'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3',
      )}
    >
      {kpis.map((k, i) => <KpiCard key={k.label} {...k} index={i} onNavigate={onNavigate} />)}
    </div>
  )
}

function KpiCard({ icon: Icon, label, value, status, statusTone, detail, tab, suffix, index, onNavigate }: {
  icon: any; label: string; value: number; status: string; statusTone: string; detail: string; tab: string; suffix?: string; index: number; onNavigate: (t: string) => void;
}) {
  const count = useCountUp(value)
  const reduced = useReducedMotion()
  return (
    <motion.button
      initial={false}
      onClick={() => onNavigate(tab)}
      whileHover={reduced ? undefined : { y: -3 }}
      whileTap={reduced ? undefined : { scale: 0.99 }}
      transition={{ type: 'spring', stiffness: 400, damping: 26 }}
      className="group relative overflow-hidden rounded-2xl border border-border/60 bg-gradient-to-br from-card/80 to-card/40 p-5 text-left hover:border-cyan-400/30 transition-colors"
      style={{ animationDelay: `${index * 60}ms` }}
    >
      <span aria-hidden className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-cyan-400/8 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
      <div className="relative flex items-start justify-between">
        <span className="icon-tile size-10 transition-transform duration-300 group-hover:scale-110"><Icon className="size-5" /></span>
        <span className={cn('inline-flex items-center gap-1.5 text-[11px] font-medium', statusTone)}>
          <span className="size-1.5 rounded-full bg-current" /> {status}
        </span>
      </div>
      <div className="relative mt-4 flex items-baseline gap-1 text-3xl font-bold tracking-tight text-foreground tabular-nums">
        {fmtNum(count)}{suffix && <span className="text-base font-semibold text-muted-foreground">{suffix}</span>}
      </div>
      <p className="relative mt-0.5 text-xs font-medium text-muted-foreground">{label}</p>
      <p className="relative mt-1 text-[11px] text-muted-foreground/60">{detail}</p>
    </motion.button>
  )
}

/* ═══════════════════════ SECTION: Quick Actions ═══════════════════════ */
function QuickActions({ onNavigate }: { onNavigate: (t: string) => void }) {
  const items = [
    { icon: Sparkles, label: 'Generate Article', desc: 'AI-written, SEO-optimized', tab: 'generate-article', primary: true },
    { icon: Search, label: 'Research Topic', desc: 'Keyword gaps & intent', tab: 'opportunities', primary: false },
    { icon: Gauge, label: 'Run SEO Audit', desc: 'Catch issues early', tab: 'opportunities', primary: false },
    { icon: Target, label: 'Create Topic Cluster', desc: 'Map content authority', tab: 'content-strategy', primary: false },
    { icon: Globe, label: 'Connect Site', desc: 'Add a publishing target', tab: 'connected-sites', primary: false },
    { icon: Send, label: 'Publish Now', desc: 'Send drafts live', tab: 'history', primary: false },
  ]
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
      {items.map((q) => (
        <Button
          key={q.label}
          variant={q.primary ? 'default' : 'outline'}
          className={cn('h-auto flex-col items-start gap-1 rounded-xl px-4 py-3.5 text-left leading-tight', !q.primary && 'hover:border-cyan-400/30 hover:bg-accent/20')}
          onClick={() => onNavigate(q.tab)}
        >
          <q.icon className={cn('size-4', q.primary ? 'text-white' : 'text-cyan-400')} />
          <span className="text-sm font-semibold">{q.label}</span>
          <span className={cn('text-[11px] font-normal', q.primary ? 'text-white/80' : 'text-muted-foreground')}>{q.desc}</span>
        </Button>
      ))}
    </div>
  )
}

/* ═══════════════════════ SECTION: Needs Attention ═══════════════════════ */
function NeedsAttention({ actions }: { actions: OverviewData['actions'] }) {
  const setDashboardTab = useAppStore((s) => s.setDashboardTab)
  if (actions.length === 0) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
        className="flex items-center gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-4 text-sm text-emerald-300">
        <ShieldCheck className="size-5 shrink-0" />
        <div>
          <p className="font-semibold">All clear</p>
          <p className="text-xs text-emerald-300/70 mt-0.5">No urgent attention items right now. Your automation is running smoothly.</p>
        </div>
      </motion.div>
    )
  }
  return (
    <div className="space-y-2.5">
      {actions.slice(0, 6).map((a, i) => {
        const Icon = actionTypeIcon[a.type] || Wrench
        const navigate = () => {
          const tab = new URLSearchParams(a.href.split('?')[1] || '').get('tab')
          if (tab) setDashboardTab(tab as any)
        }
        return (
          <motion.div
            key={a.id}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.05 }}
            className={cn('group flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border px-4 py-3', severityColor[a.severity])}
          >
            <div className="flex items-start gap-3 flex-1 min-w-0">
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-background/40">
                <Icon className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                  {a.title}
                  <span className={cn('rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide', severityColor[a.severity].split(' ').pop())}>
                    {a.severity}
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">{a.description}</p>
              </div>
            </div>
            <Button size="sm" variant="outline" onClick={navigate} className="shrink-0 rounded-lg self-start sm:self-auto group-hover:border-cyan-400/30">
              {a.cta} <ArrowRight className="ml-1.5 size-3.5 transition-transform group-hover:translate-x-0.5" />
            </Button>
          </motion.div>
        )
      })}
    </div>
  )
}

/* ═══════════════════════ SECTION: BlogPilot Insights ═══════════════════════ */
function InsightsSection({ insights }: { insights: OverviewData['insights'] }) {
  const toneStyle: Record<string, string> = {
    warning: 'border-amber-500/20 bg-amber-500/10 text-amber-300',
    success: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300',
    info: 'border-cyan-500/20 bg-cyan-500/10 text-cyan-300',
  }
  const toneIcon: Record<string, any> = { warning: ShieldAlert, success: CheckCircle2, info: Sparkles }
  if (insights.length === 0) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-border/60 bg-card/40 px-4 py-5 text-sm text-muted-foreground">
        <Sparkles className="size-5 text-cyan-400 shrink-0" />
        <span>Insights will appear as your real data grows — drafts, scores, scheduled posts, and search activity.</span>
      </div>
    )
  }
  return (
    <div className="relative space-y-2.5 before:absolute before:left-[13px] before:top-3 before:bottom-3 before:w-px before:bg-border/50">
      {insights.map((ins, i) => {
        const Icon = toneIcon[ins.tone] || Sparkles
        return (
          <motion.div key={ins.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
            className="relative flex items-start gap-3 rounded-xl border border-border/60 bg-card/40 px-4 py-3">
            <span className={cn('relative z-10 mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg', toneStyle[ins.tone])}>
              <Icon className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">{ins.title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{ins.detail}</p>
              {ins.href && (
                <p className="mt-1 text-[11px] font-medium text-cyan-400/80">→ View details</p>
              )}
            </div>
          </motion.div>
        )
      })}
    </div>
  )
}

/* ═══════════════════════ SECTION: SEO Analytics (GSC) ═══════════════════════ */
function SeoSection({ gsc, onNavigate }: { gsc: OverviewData['gsc']; onNavigate: (t: string) => void }) {
  if (!gsc.connected) {
    const reasonText =
      gsc.reason === 'needs_reconnect' ? 'Your Google grant needs reauthorization with Search Console access.'
      : gsc.error || 'Connect Google Search Console to view live clicks, impressions, CTR, and position.'
    return (
      <div className="relative min-h-[240px] rounded-xl border border-dashed border-border bg-card/30 flex items-center justify-center overflow-hidden">
        <div className="absolute inset-0 backdrop-blur-[2px] bg-background/60" />
        <div className="relative z-10 flex flex-col items-center text-center px-6 max-w-md">
          <span className="icon-tile size-12"><Gauge className="size-6" /></span>
          <p className="mt-3 text-sm font-semibold text-foreground">Search Console not linked</p>
          <p className="mt-1 text-xs text-muted-foreground">{reasonText}</p>
          <Button size="sm" className="mt-4 rounded-xl bg-brand text-primary-foreground hover:bg-brand/90" onClick={() => onNavigate('opportunities')}>
            Connect Google Search Console <ArrowRight className="ml-1.5 size-3.5" />
          </Button>
        </div>
      </div>
    )
  }
  const t = gsc.totals!
  const delta = (cur: number, prev: number) => prev > 0 ? Math.round(((cur - prev) / prev) * 100) : 0
  const cards = [
    { label: 'Clicks', val: t.current.clicks, d: delta(t.current.clicks, t.previous.clicks), icon: MousePointerClick, invert: false },
    { label: 'Impressions', val: t.current.impressions, d: delta(t.current.impressions, t.previous.impressions), icon: BarChart3, invert: false },
    { label: 'CTR', val: t.current.ctr, d: delta(t.current.ctr, t.previous.ctr), icon: TrendingUp, invert: false, suffix: '%' },
    { label: 'Avg Position', val: t.current.position, d: delta(t.current.position, t.previous.position), icon: Gauge, invert: true },
  ]
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {gsc.period?.startDate} → {gsc.period?.endDate}
          <span className="mx-1.5 text-muted-foreground/40">·</span>
          <span className="inline-flex items-center gap-1 text-cyan-400"><Activity className="size-3" /> {gsc.totalSitesBound} bound site(s)</span>
        </p>
        <Badge variant="outline" className="rounded-lg text-muted-foreground">Prev: {gsc.comparisonPeriod?.startDate} → {gsc.comparisonPeriod?.endDate}</Badge>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {cards.map((c) => {
          const up = c.invert ? c.d < 0 : c.d > 0
          return (
            <div key={c.label} className="rounded-xl border border-border/60 bg-card/40 p-4">
              <p className="text-xs text-muted-foreground flex items-center gap-1.5"><c.icon className="size-3.5 text-cyan-400" /> {c.label}</p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
                {c.suffix ? `${c.val}${c.suffix}` : fmtNum(Math.round(c.val))}
              </p>
              <p className={cn('mt-1 text-[11px] font-medium', up ? 'text-emerald-400' : c.d === 0 ? 'text-muted-foreground/60' : 'text-rose-400')}>
                {c.d === 0 ? 'no change' : `${up ? '▲' : '▼'} ${Math.abs(c.d)}% vs prev`}
              </p>
            </div>
          )
        })}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5"><Search className="size-3.5 text-violet-400" /> Top Queries</p>
          {gsc.topQueries.length === 0 ? <p className="text-xs text-muted-foreground/60">No query data this period.</p> : (
            <div className="space-y-1.5">
              {gsc.topQueries.slice(0, 5).map((q, i) => (
                <div key={i} className="flex items-center gap-2 text-xs">
                  <span className="w-5 text-muted-foreground/60 tabular-nums">{i + 1}</span>
                  <span className="flex-1 truncate text-foreground/80">{q.key}</span>
                  <span className="text-muted-foreground/60 tabular-nums">{fmtNum(q.impressions)} imp</span>
                  <span className="text-cyan-400 tabular-nums w-10 text-right">{q.ctr}%</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5"><Globe className="size-3.5 text-cyan-400" /> Top Pages</p>
          {gsc.topPages.length === 0 ? <p className="text-xs text-muted-foreground/60">No page data this period.</p> : (
            <div className="space-y-1.5">
              {gsc.topPages.slice(0, 5).map((p, i) => (
                <div key={i} className="flex items-center gap-2 text-xs">
                  <span className="w-5 text-muted-foreground/60 tabular-nums">{i + 1}</span>
                  <span className="flex-1 truncate text-foreground/80">{p.key.replace(/^https?:\/\/[^/]+/, '') || p.key}</span>
                  <span className="text-violet-400 tabular-nums">{p.clicks} clk</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/* ═══════════════════════ SECTION: Content ═══════════════════════ */
function ContentSection({ aa, onNavigate }: { aa: OverviewData['articleAnalytics']; onNavigate: (t: string) => void }) {
  const dist = [
    { name: 'Published', value: aa.statusCounts.PUBLISHED, color: '#1F6B43' },
    { name: 'Draft', value: aa.statusCounts.DRAFT, color: '#1D4B37' },
    { name: 'Scheduled', value: aa.statusCounts.SCHEDULED, color: '#1D4B37' },
  ].filter((d) => d.value > 0)

  const monthly = [...aa.monthly].slice(-12)

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <SectionCard title="Pipeline" icon={Sparkles} className="lg:col-span-1">
          {dist.length === 0 ? <p className="text-sm text-muted-foreground/60 py-6 text-center">No articles in this period.</p> : (
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={dist} cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={4} dataKey="value">
                    {dist.map((d, i) => <Cell key={i} fill={d.color} />)}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ color: '#E7EDE8', fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>

        <SectionCard title="Languages" icon={Globe} className="lg:col-span-1">
          {aa.languages.length === 0 ? <p className="text-sm text-muted-foreground/60 py-6 text-center">No language data.</p> : (
            <div className="space-y-2.5 pt-1">
              {aa.languages.slice(0, 5).map((l) => {
                const pct = aa.articleCount > 0 ? Math.round((l.value / aa.articleCount) * 100) : 0
                return (
                  <div key={l.name}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-foreground/80">{l.name || 'Unknown'}</span>
                      <span className="text-muted-foreground">{l.value} · {pct}%</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-muted/40 overflow-hidden">
                      <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </SectionCard>

        <SectionCard title="Workflow" icon={Zap} className="lg:col-span-1">
          <div className="space-y-2">
            {[
              { label: 'Generate New Article', tab: 'generate-article', icon: Sparkles },
              { label: 'Continue Last Draft', tab: 'history', icon: Clock },
              { label: 'Explore SEO Opportunities', tab: 'opportunities', icon: Gauge },
              { label: 'Manage Link Library', tab: 'link-library', icon: Link2 },
              { label: 'Open Campaigns', tab: 'affiliate-campaigns', icon: Wallet },
            ].map((q) => (
              <Button key={q.label} variant="outline" size="sm" className="w-full justify-start rounded-lg" onClick={() => onNavigate(q.tab)}>
                <q.icon className="size-4 mr-2 text-cyan-400" /> {q.label}
              </Button>
            ))}
          </div>
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Top Performers" icon={TrendingUp}>
          {aa.best.length === 0 ? <p className="text-sm text-muted-foreground/60 py-6 text-center">No scored articles.</p> : (
            <div className="space-y-2">
              {aa.best.map((b) => (
                <div key={b.id} className="flex items-center gap-2.5 text-sm">
                  <span className="flex-1 truncate text-foreground/85">{b.title}</span>
                  <span className="inline-flex items-center gap-1.5 text-xs">
                    <span className="h-1.5 w-16 rounded-full bg-muted/40 overflow-hidden"><span className={cn('block h-full rounded-full', b.seoScore >= 70 ? 'bg-emerald-400' : 'bg-amber-400')} style={{ width: `${b.seoScore}%` }} /></span>
                    <span className={cn('font-semibold tabular-nums', b.seoScore >= 70 ? 'text-emerald-400' : 'text-amber-400')}>{b.seoScore}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
        <SectionCard title="Needs Attention" icon={FileWarning}>
          {aa.requiresAttention.length === 0 ? <p className="text-sm text-muted-foreground/60 py-6 text-center">Nothing flagged.</p> : (
            <div className="space-y-2">
              {aa.requiresAttention.slice(0, 5).map((a) => (
                <div key={a.id} className="flex items-center gap-2 text-sm">
                  <span className="flex-1 truncate text-foreground/85">{a.title}</span>
                  <span className={cn('rounded-md px-1.5 py-0.5 text-[10px] font-medium', a.seoScore === null ? 'bg-sky-500/15 text-sky-300' : 'bg-amber-500/15 text-amber-300')}>
                    {a.seoScore === null ? 'unscored' : `${a.seoScore}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      <SectionCard title="Generated vs Published" icon={BarChart3} description="Content velocity across the selected period.">
        {monthly.length === 0 ? <p className="text-sm text-muted-foreground/60 py-6 text-center">No activity this period.</p> : (
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
                <XAxis dataKey="month" stroke="#8A8F88" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#8A8F88" fontSize={11} allowDecimals={false} tickLine={false} axisLine={false} width={28} />
                <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgba(34,211,238,0.06)' }} />
                <Legend wrapperStyle={{ color: '#E7EDE8', fontSize: '12px' }} />
                <Bar dataKey="articles" name="Generated" fill="#1D4B37" radius={[4, 4, 0, 0]} maxBarSize={18} />
                <Bar dataKey="published" name="Published" fill="#1D4B37" radius={[4, 4, 0, 0]} maxBarSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </SectionCard>
    </div>
  )
}

/* ═══════════════════════ SECTION: Sites Overview ═══════════════════════ */
function SitesOverview({ sites, onNavigate }: { sites: SiteOverview[]; onNavigate: (t: string) => void }) {
  if (sites.length === 0) {
    return (
      <EmptyState icon={Globe} title="No website connected yet"
        description="Connect your first site to unlock SEO intelligence, publishing, and growth automation."
        actionLabel="Connect Website" onAction={() => onNavigate('connected-sites')} hint="Supports WordPress, Blogger, Webhook & Custom CMS." />
    )
  }
  return (
    <div className="overflow-x-auto -mx-1">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wider text-muted-foreground/70 border-b border-border/50">
            <th className="px-3 py-2.5 font-medium">Site</th>
            <th className="px-3 py-2.5 font-medium">Last Sync</th>
            <th className="px-3 py-2.5 font-medium">Last Published</th>
            <th className="px-3 py-2.5 font-medium">SEO Health</th>
            <th className="px-3 py-2.5 font-medium text-right">Quick actions</th>
          </tr>
        </thead>
        <tbody>
          {sites.map((s) => (
            <tr key={s.id} className="border-b border-border/40 hover:bg-accent/40 transition-colors">
              <td className="px-3 py-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={cn('size-2 rounded-full shrink-0', s.isActive ? 'bg-emerald-400' : 'bg-muted-foreground/50')} />
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 font-medium text-foreground">
                      <span className="truncate max-w-[150px]">{s.name}</span>
                      <Badge variant="outline" className="rounded-md text-[10px]">{s.platform}</Badge>
                    </p>
                    <a href={s.url} target="_blank" rel="noreferrer noopener" className="text-xs text-muted-foreground hover:text-cyan-400 inline-flex items-center gap-1 max-w-[160px] truncate">
                      {s.url.replace(/^https?:\/\//, '')} <ExternalLink className="size-3" />
                    </a>
                  </div>
                </div>
              </td>
              <td className="px-3 py-3 text-muted-foreground whitespace-nowrap">{s.lastSyncAt ? fmtTime(s.lastSyncAt) : 'Never'}</td>
              <td className="px-3 py-3">
                {s.lastPublishedAt ? <span className="text-muted-foreground whitespace-nowrap text-xs">{s.lastPublishedTitle || 'Article'} · {fmtTime(s.lastPublishedAt)}</span> : <span className="text-muted-foreground/50">—</span>}
              </td>
              <td className="px-3 py-3">
                {s.seoHealth !== null ? (
                  <span className={cn('inline-flex items-center gap-1.5 text-sm font-semibold tabular-nums', s.seoHealth >= 70 ? 'text-emerald-400' : s.seoHealth >= 50 ? 'text-amber-400' : 'text-rose-400')}>{s.seoHealth}/100</span>
                ) : <span className="text-muted-foreground/50">—</span>}
              </td>
              <td className="px-3 py-3">
                <div className="flex items-center justify-end gap-1">
                  {[['Manage', 'connected-sites'], ['SEO', 'opportunities'], ['Publish', 'generate-article']].map(([label, tab]) => (
                    <Button key={label} variant="ghost" size="sm" className="rounded-lg h-7 px-2 text-xs" onClick={() => onNavigate(tab)}>{label}</Button>
                  ))}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* ═══════════════════════ SECTION: Monetization / Affiliate ═══════════════════════ */
function MonetizationSection({ monetization, onNavigate }: { monetization: Monetization; onNavigate: (t: string) => void }) {
  if (!monetization.connected) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card/30 flex flex-col sm:flex-row items-center justify-between gap-4 px-6 py-7 text-center sm:text-left">
        <div className="flex items-center gap-4">
          <span className="icon-tile size-12 shrink-0"><Wallet className="size-6" /></span>
          <div>
            <p className="text-sm font-semibold text-foreground">Monetize your content</p>
            <p className="mt-0.5 text-xs text-muted-foreground max-w-sm">Connect an affiliate network to start earning from clicks with tracked links.</p>
          </div>
        </div>
        <Button className="rounded-xl bg-brand text-primary-foreground hover:bg-brand/90 shrink-0" onClick={() => onNavigate('affiliate-credentials')}>
          Connect an affiliate network <ArrowRight className="ml-1.5 size-4" />
        </Button>
      </div>
    )
  }
  const cards = [
    { icon: MousePointerClick, label: 'Clicks (30d)', value: monetization.clicks30d, tone: 'text-cyan-400' },
    { icon: Wallet, label: 'Tracked links', value: monetization.trackedLinks, tone: 'text-violet-400' },
    { icon: History, label: 'Clicks (total)', value: monetization.clicksTotal, tone: 'text-emerald-400' },
    { icon: ShieldAlert, label: 'Unsafe links', value: monetization.unsafeLinks, tone: monetization.unsafeLinks > 0 ? 'text-rose-400' : 'text-emerald-400' },
  ]
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border border-border/60 bg-card/40 p-4">
            <p className="text-xs text-muted-foreground flex items-center gap-1.5"><c.icon className={cn('size-3.5', c.tone)} /> {c.label}</p>
            <p className="mt-1.5 text-2xl font-bold text-foreground tabular-nums">{fmtNum(c.value)}</p>
          </div>
        ))}
      </div>
      {monetization.topArticles.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Top converting content</p>
          <div className="space-y-1.5">
            {monetization.topArticles.map((a, i) => (
              <div key={i} className="flex items-center gap-2 text-xs">
                <span className="w-5 text-muted-foreground/60 tabular-nums">{i + 1}</span>
                <span className="flex-1 truncate text-foreground/80">{a.title}</span>
                <span className="inline-flex items-center gap-1 text-cyan-400 font-semibold"><MousePointerClick className="size-3" /> {a.clicks30d}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      <p className="text-[11px] text-muted-foreground/60">Clicks are real redirect hits. Conversion/revenue reporting appears when your network API is connected.</p>
    </div>
  )
}

/* ═══════════════════════ SECTION: Activity ═══════════════════════ */
function ActivitySection({ activity, onNavigate }: { activity: OverviewData['activity']; onNavigate: (t: string) => void }) {
  return (
    <SectionCard
      title="Publishing Activity" icon={Activity}
      action={activity.pendingCount > 0 ? <Badge className="rounded-lg bg-amber-500/15 text-amber-300 border-amber-500/20 border">{activity.pendingCount} pending</Badge> : undefined}
    >
      {activity.activities.length === 0 ? (
        <p className="text-sm text-muted-foreground/60 py-6 text-center">No system or publishing activity yet.</p>
      ) : (
        <div className="relative">
          {activity.activities.slice(0, 7).map((a, i, arr) => {
            const Icon = activityStatusIcon[a.status] || Activity
            const color = a.status === 'success' ? 'text-emerald-400' : a.status === 'failed' ? 'text-rose-400' : a.status === 'rejected' ? 'text-amber-400' : 'text-cyan-400'
            const bg = a.status === 'success' ? 'bg-emerald-500/15' : a.status === 'failed' ? 'bg-rose-500/15' : 'bg-cyan-500/15'
            return (
              <div key={a.id} className="relative flex gap-3 pb-4">
                {i < arr.length - 1 && <span className="absolute left-[11px] top-6 bottom-0 w-px bg-border/50" />}
                <span className={cn('relative z-10 mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full', bg)}>
                  <Icon className={cn('size-3.5', color)} />
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-foreground">
                    {a.targetLabel || a.action.replace(/-/g, ' ')}
                    {a.reason && <span className="text-muted-foreground"> — {a.reason}</span>}
                  </p>
                  <p className="text-[11px] text-muted-foreground/60 mt-0.5">
                    <span className="capitalize">{a.agent}</span> · {fmtTime(a.createdAt)}
                    {a.error && <span className="text-rose-400/70"> · {a.error}</span>}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      )}
      <Button variant="ghost" size="sm" className="mt-2 rounded-lg text-muted-foreground" onClick={() => onNavigate('history')}>
        View full activity <ArrowRight className="ml-1.5 size-3.5" />
      </Button>
    </SectionCard>
  )
}

/* ═══════════════════════ SECTION: Integrations ═══════════════════════ */
function IntegrationsSection({ health }: { health: OverviewData['integrationHealth'] }) {
  const summary = health.reduce((acc, h) => { acc[h.status] = (acc[h.status] || 0) + 1; return acc }, {} as Record<string, number>)
  const okCount = (summary.healthy || 0) + (summary.connected || 0) + (summary.configured || 0)
  const statusDot: Record<string, string> = {
    healthy: 'bg-emerald-400', connected: 'bg-emerald-400', configured: 'bg-cyan-400',
    degraded: 'bg-amber-400', unavailable: 'bg-rose-400', requires_reauthorization: 'bg-rose-400',
    not_configured: 'bg-muted-foreground/50',
  }
  return (
    <SectionCard title="Integration Health" icon={PlugZap} description="Real-time status of connected services."
      action={<Badge variant="outline" className="rounded-lg text-muted-foreground">{okCount}/{health.length} ready</Badge>}>
      {health.length === 0 ? <p className="text-sm text-muted-foreground/60 py-6 text-center">No integration status available.</p> : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {health.map((h) => (
            <div key={h.id} className="flex items-center gap-3 rounded-xl border border-border/60 bg-card/40 px-3.5 py-2.5">
              <span className={cn('size-2.5 rounded-full shrink-0', statusDot[h.status] || 'bg-muted-foreground/50')} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground">{h.label}</p>
                <p className="text-xs text-muted-foreground truncate">{h.detail}</p>
              </div>
              <Badge variant="outline" className={cn('rounded-lg capitalize text-[11px]', statusColor[h.status] || '')}>
                {h.status.replace(/_/g, ' ')}
              </Badge>
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  )
}

/* ═══════════════════════ SECTION: AI Usage ═══════════════════════ */
function AiUsageSection({ aiUsage }: { aiUsage: OverviewData['aiUsage'] }) {
  const totalModelOps = aiUsage.byModel.reduce((s, m) => s + m.operations, 0)
  return (
    <SectionCard title="AI Usage" icon={Zap} description="Real usage from the AI ledger — never fabricated.">
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="rounded-xl border border-border/60 bg-card/40 p-3">
          <p className="text-xs text-muted-foreground">Operations</p>
          <p className="mt-1 text-xl font-bold text-foreground tabular-nums">{fmtNum(aiUsage.operations)}</p>
        </div>
        <div className="rounded-xl border border-border/60 bg-card/40 p-3">
          <p className="text-xs text-muted-foreground">Output</p>
          <p className="mt-1 text-xl font-bold text-foreground tabular-nums">{fmtNum(aiUsage.outputChars)} ch</p>
        </div>
        <div className="rounded-xl border border-border/60 bg-card/40 p-3">
          <p className="text-xs text-muted-foreground">Credits consumed</p>
          <p className="mt-1 text-xl font-bold text-foreground tabular-nums">{aiUsage.creditsConsumed}</p>
        </div>
        <div className="rounded-xl border border-border/60 bg-card/40 p-3">
          <p className="text-xs text-muted-foreground">Failed</p>
          <p className={cn('mt-1 text-xl font-bold tabular-nums', aiUsage.failed > 0 ? 'text-rose-400' : 'text-emerald-400')}>{aiUsage.failed}</p>
        </div>
      </div>
      {aiUsage.byModel.length > 0 ? (
        <div className="space-y-1.5">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Model Breakdown</p>
          {aiUsage.byModel.map((m) => {
            const pct = totalModelOps > 0 ? Math.round((m.operations / totalModelOps) * 100) : 0
            return (
              <div key={m.model}>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-foreground/80 truncate max-w-[180px]">{m.model}</span>
                  <span className="text-muted-foreground tabular-nums">{m.operations} ops · {pct}%</span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-muted/40 overflow-hidden">
                  <div className="h-full rounded-full bg-fuchsia-400" style={{ width: `${pct}%` }} />
                </div>
              </div>
            )
          })}
        </div>
      ) : <p className="text-sm text-muted-foreground/60 py-4 text-center">No AI usage recorded yet.</p>}
      <p className="mt-3 text-[11px] text-muted-foreground/60">No provider keys, tokens, or server traces are exposed.</p>
    </SectionCard>
  )
}

/* ═══════════════════════ Main Command Center ═══════════════════════ */

const containerVariants = { hidden: {}, visible: { transition: { staggerChildren: 0.05 } } }
const itemVariants = { hidden: { opacity: 0, y: 14 }, visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] as any } } }
const fadeIn = { hidden: { opacity: 0 }, visible: { opacity: 1, transition: { duration: 0.3 } } }

export default function AnalyticsPage() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<OverviewData | null>(null)
  const [range, setRange] = useState(() => {
    if (typeof window === 'undefined') return 30
    try { return Number(localStorage.getItem(RANGE_KEY)) || 30 } catch { return 30 }
  })
  const setDashboardTab = useAppStore((s) => s.setDashboardTab)
  const [refreshing, setRefreshing] = useState(false)
  const reduced = useReducedMotion()

  const loadData = useCallback(async (days: number, silent = false) => {
    if (!silent) setLoading(true)
    else setRefreshing(true)
    setError(null)
    try {
      const res = await fetch(`/api/dashboard/overview?days=${days}`)
      const json = await res.json()
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Failed to load dashboard')
      setData(json)
    } catch (err: any) {
      setError(err?.message || 'Failed to load dashboard')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => { loadData(range) }, [range, loadData])

  const applyRange = (days: number) => {
    setRange(days)
    try { localStorage.setItem(RANGE_KEY, String(days)) } catch {}
  }

  const navigate = (tab: string) => {
    if ((['opportunities', 'content-strategy', 'analytics', 'generate-article', 'history', 'link-library', 'connected-sites', 'affiliate-campaigns', 'affiliate-credentials', 'editor', 'billing'] as string[]).includes(tab)) {
      setDashboardTab(tab as any)
    }
  }

  // Loading skeleton matching final layout
  if (loading) {
    return (
      <div className="space-y-5">
        <div className="h-[220px] rounded-2xl border border-border bg-card/30 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-[140px] rounded-2xl border border-border bg-card/30 animate-pulse" style={{ animationDelay: `${i * 80}ms` }} />)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-[280px] rounded-2xl border border-border bg-card/30 animate-pulse" style={{ animationDelay: `${i * 100}ms` }} />)}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="space-y-5">
        <PageHeader title="Command Center" kicker="Workspace" icon={BarChart3} description="A live view across your sites, SEO, content, AI usage, and integrations." />
        <InlineError message={error} onRetry={() => loadData(range)} />
      </div>
    )
  }

  if (!data) return null

  const seoDelta = data.gsc.totals
    ? { label: 'clicks', pct: data.gsc.totals.previous.clicks > 0 ? Math.round(((data.gsc.totals.current.clicks - data.gsc.totals.previous.clicks) / data.gsc.totals.previous.clicks) * 100) : 0 }
    : null

  return (
    <motion.div variants={reduced ? undefined : containerVariants} initial={reduced ? false : 'hidden'} animate={reduced ? false : 'visible'} className="space-y-5">
      {/* Controls + freshness */}
      <div className="flex items-center justify-between gap-3">
        <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground/70">
          <span className={cn('size-1.5 rounded-full', refreshing ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400')} />
          {refreshing ? 'Syncing…' : `${freshness(data.fetchedAt)} · ${data.summary.activeSites} active site${data.summary.activeSites === 1 ? '' : 's'}`}
        </p>
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 rounded-xl border border-border bg-card/50 p-1">
            {RANGES.map((r) => (
              <button key={r.days} onClick={() => applyRange(r.days)}
                className={cn('rounded-lg px-2.5 py-1 text-xs font-medium transition-colors', range === r.days ? 'bg-brand/10 text-brand border border-brand/25' : 'text-muted-foreground hover:text-foreground')}>
                {r.label}
              </button>
            ))}
          </div>
          <button onClick={() => loadData(range, true)} title="Refresh"
            className={cn('inline-flex items-center gap-1.5 rounded-xl border border-border bg-card/50 px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors', refreshing && 'opacity-60')}>
            <RefreshCw className={cn('size-3.5', refreshing && 'animate-spin')} /> Refresh
          </button>
        </div>
      </div>

      {/* Hero */}
      <motion.div variants={fadeIn}>
        <Hero summary={data.summary} sites={data.sites} pendingApprovals={data.activity.pendingCount}
          credits={data.summary.credits} avgSeo={data.summary.avgSeo}
          onGenerate={() => navigate('generate-article')} onNavigate={navigate} />
      </motion.div>

      {/* Quick Actions */}
      <motion.div variants={itemVariants}>
        <QuickActions onNavigate={navigate} />
      </motion.div>

      {/* KPI strip */}
      <motion.div variants={itemVariants}>
        <KpiSection summary={data.summary} seoDelta={seoDelta}
          organicClicks={data.gsc.totals ? data.gsc.totals.current.clicks : data.summary.affiliateClicks30d}
          onNavigate={navigate} />
      </motion.div>

      {/* Needs Attention + Insights */}
      <motion.div variants={itemVariants} className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <SectionCard title="Needs Attention" icon={AlertTriangle} description="Real issues that need your next action — ranked by priority.">
            <NeedsAttention actions={data.actions} />
          </SectionCard>
        </div>
        <SectionCard title="BlogPilot Insights" icon={Sparkles} description="Intelligent observations derived from your real data.">
          <InsightsSection insights={data.insights} />
        </SectionCard>
      </motion.div>

      {/* SEO */}
      <motion.div variants={itemVariants}>
        <SectionCard title="SEO Analytics" icon={Gauge} description="Live Google Search Console metrics with period comparison.">
          <SeoSection gsc={data.gsc} onNavigate={navigate} />
        </SectionCard>
      </motion.div>

      {/* Sites */}
      <motion.div variants={itemVariants}>
        <SectionCard title="Website / Project Overview" icon={LayoutGrid} description="Sync status and per-site SEO health for every connected destination.">
          <SitesOverview sites={data.sites} onNavigate={navigate} />
        </SectionCard>
      </motion.div>

      {/* Content */}
      <motion.div variants={itemVariants}>
        <ContentSection aa={data.articleAnalytics} onNavigate={navigate} />
      </motion.div>

      {/* Monetization + Activity */}
      <motion.div variants={itemVariants} className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard title="Monetization" icon={Wallet} description="Affiliate performance from real tracked clicks.">
          <MonetizationSection monetization={data.monetization} onNavigate={navigate} />
        </SectionCard>
        <ActivitySection activity={data.activity} onNavigate={navigate} />
      </motion.div>

      {/* AI Usage + Integrations */}
      <motion.div variants={itemVariants} className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <AiUsageSection aiUsage={data.aiUsage} />
        <IntegrationsSection health={data.integrationHealth} />
      </motion.div>

      <p className="text-center text-[11px] text-muted-foreground/50 pt-2">
        BlogPilot Command Center · data updates every 30s · all metrics reflect your real workspace data.
      </p>
    </motion.div>
  )
}
