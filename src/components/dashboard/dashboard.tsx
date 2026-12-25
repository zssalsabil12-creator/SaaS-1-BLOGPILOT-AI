'use client'

import { useState, useEffect, useSyncExternalStore } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { motion, AnimatePresence, MotionConfig } from 'framer-motion'
import {
  BarChart3,
  PenTool,
  Clock,
  Workflow,
  CalendarDays,
  Globe,
  DollarSign,
  CreditCard,
  ChevronsLeft,
  ChevronRight,
  ChevronsRight,
  ChevronDown,
  Menu,
  Search,
  Zap,
  Goal,
  Layers,
  Megaphone,
  Link2,
  X,
  LayoutDashboard,
  MessageCircleQuestion,
  Bot,
  Keyboard,
  KeyRound,
  Swords,
  Eye,
  History,
  Share2,
  Banknote,
  Wallet,
  Users,
  FileText,
  Plug,
  Plus,
  Gauge,
  Settings,
} from 'lucide-react'
import dynamic from 'next/dynamic'
import { cn } from '@/lib/utils'
import { useAppStore, type DashboardTab } from '@/lib/store'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { SiteSwitcher } from './site-switcher'
import { ProNudge, ListSkeleton } from './dashboard-primitives'
import { NotificationsBell } from './notifications-bell'
import { ShortcutsDialog } from './shortcuts-dialog'

function TabFallback() {
  return (
    <div role="status" aria-label="Loading section" className="space-y-4">
      <div className="h-8 w-48 animate-pulse rounded-lg bg-muted/60" />
      <ListSkeleton rows={3} />
    </div>
  );
}

// ── Code-split workspace tabs (cold-start fix) ──────────────────────
// The shell used to statically import all ~27 tab modules, so the first
// dashboard SSR evaluated TipTap + charts + every page even though only one
// tab renders (15–20s stone-cold on self-hosted Windows, flaking the 20s
// E2E navigation budget). Each tab now loads on demand without SSR;
// the fallback matches the page skeleton language.
const RankingsPage = dynamic(() => import('./rankings-page'), { loading: () => <TabFallback />, ssr: false })
const ContentStrategyPage = dynamic(() => import('./content-strategy-page'), { loading: () => <TabFallback />, ssr: false })
const GenerateArticlePage = dynamic(() => import('./generate-article-page'), { loading: () => <TabFallback />, ssr: false })
const ContentBriefPage = dynamic(() => import('./content-brief-page'), { loading: () => <TabFallback />, ssr: false })
const ContentCalendarPage = dynamic(() => import('./content-calendar-page'), { loading: () => <TabFallback />, ssr: false })
const HistoryPage = dynamic(() => import('./history-page'), { loading: () => <TabFallback />, ssr: false })
const ConnectedSitesPage = dynamic(() => import('./connected-sites-page'), { loading: () => <TabFallback />, ssr: false })
const PaymentCredentialsPage = dynamic(() => import('./payment-credentials-page'), { loading: () => <TabFallback />, ssr: false })
const AffiliateCampaignsPage = dynamic(() => import('./affiliate-campaigns-page'), { loading: () => <TabFallback />, ssr: false })
const BillingPage = dynamic(() => import('./billing-page'), { loading: () => <TabFallback />, ssr: false })
const EditorPage = dynamic(() => import('./editor-page'), { loading: () => <TabFallback />, ssr: false })
const GrowthCommandCenter = dynamic(() => import('./growth-command-center').then((m) => m.GrowthCommandCenter), { loading: () => <TabFallback />, ssr: false })
const AgencyPage = dynamic(() => import('./agency-page').then((m) => m.AgencyPage), { loading: () => <TabFallback />, ssr: false })
const ReportsPage = dynamic(() => import('./reports-page').then((m) => m.ReportsPage), { loading: () => <TabFallback />, ssr: false })
const IntegrationsPage = dynamic(() => import('./integrations-page').then((m) => m.IntegrationsPage), { loading: () => <TabFallback />, ssr: false })
const UsagePage = dynamic(() => import('./usage-page').then((m) => m.UsagePage), { loading: () => <TabFallback />, ssr: false })
const SettingsPage = dynamic(() => import('./settings-page').then((m) => m.SettingsPage), { loading: () => <TabFallback />, ssr: false })
const GrowthOpportunitiesBoard = dynamic(() => import('./growth-opportunities-board').then((m) => m.GrowthOpportunitiesBoard), { loading: () => <TabFallback />, ssr: false })
const AskEnginePage = dynamic(() => import('./ask-engine-page').then((m) => m.AskEnginePage), { loading: () => <TabFallback />, ssr: false })
const AutopilotPage = dynamic(() => import('./autopilot-page').then((m) => m.AutopilotPage), { loading: () => <TabFallback />, ssr: false })
const KeywordIntelligencePage = dynamic(() => import('./keyword-intelligence-page').then((m) => m.KeywordIntelligencePage), { loading: () => <TabFallback />, ssr: false })
const CompetitorCounterattackPage = dynamic(() => import('./competitor-counterattack-page').then((m) => m.CompetitorCounterattackPage), { loading: () => <TabFallback />, ssr: false })
const AiSearchAuditorPage = dynamic(() => import('./ai-search-auditor-page').then((m) => m.AiSearchAuditorPage), { loading: () => <TabFallback />, ssr: false })
const AiVisibilityPage = dynamic(() => import('./ai-visibility-page').then((m) => m.AiVisibilityPage), { loading: () => <TabFallback />, ssr: false })
const MonetizationEnginePage = dynamic(() => import('./monetization-engine-page').then((m) => m.MonetizationEnginePage), { loading: () => <TabFallback />, ssr: false })
const RevenueAnalyticsPage = dynamic(() => import('./revenue-analytics-page').then((m) => m.RevenueAnalyticsPage), { loading: () => <TabFallback />, ssr: false })
const ContentDecayPage = dynamic(() => import('./content-decay-page').then((m) => m.ContentDecayPage), { loading: () => <TabFallback />, ssr: false })
const DistributePage = dynamic(() => import('./distribute-page').then((m) => m.DistributePage), { loading: () => <TabFallback />, ssr: false })
const LinkLibraryPage = dynamic(() => import('./link-library-page').then((m) => m.LinkLibraryPage), { loading: () => <TabFallback />, ssr: false })

interface NavItem {
  id: DashboardTab
  label: string
  icon: React.ComponentType<{ className?: string }>
  /** The single-letter keyboard shortcut that jumps to this tab. */
  hint?: string
}

interface NavGroup {
  label: string
  items: NavItem[]
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { id: 'command', label: 'Command Center', icon: LayoutDashboard, hint: 'C' },
    ],
  },
  {
    label: 'Discover',
    items: [
      { id: 'opportunities', label: 'Opportunities', icon: Goal, hint: 'O' },
      { id: 'keywords', label: 'Keywords', icon: KeyRound },
      { id: 'competitors', label: 'Competitors', icon: Swords },
      { id: 'content-strategy', label: 'Content Strategy', icon: Layers, hint: 'S' },
      { id: 'analytics', label: 'Rankings', icon: BarChart3, hint: 'A' },
      { id: 'decay', label: 'Decay & Recovery', icon: History },
      { id: 'ai-search-auditor', label: 'AI Search', icon: Globe },
      { id: 'ai-visibility', label: 'AI Visibility', icon: Eye },
    ],
  },
  {
    label: 'Create',
    items: [
      { id: 'generate-article', label: 'Generate Article', icon: PenTool, hint: 'G' },
      { id: 'content-brief', label: 'Content Pipeline', icon: Workflow },
      { id: 'calendar', label: 'Content Calendar', icon: CalendarDays },
      { id: 'history', label: 'Articles', icon: Clock, hint: 'H' },
      { id: 'distribute', label: 'Distribute', icon: Share2 },
      { id: 'link-library', label: 'Link Library', icon: Link2, hint: 'L' },
    ],
  },
  {
    label: 'Grow',
    items: [
      { id: 'monetization', label: 'Monetization', icon: DollarSign },
      { id: 'revenue', label: 'Revenue', icon: Banknote },
      { id: 'affiliate-campaigns', label: 'Affiliate Campaigns', icon: Megaphone },
      { id: 'ask', label: 'Ask AI', icon: MessageCircleQuestion },
      { id: 'autopilot', label: 'Autopilot', icon: Bot },
    ],
  },
  {
    label: 'Manage',
    items: [
      { id: 'connected-sites', label: 'Connected Sites', icon: Globe },
      { id: 'agency', label: 'Agency', icon: Users },
      { id: 'reports', label: 'Reports', icon: FileText },
      { id: 'integrations', label: 'Integrations', icon: Plug },
      { id: 'usage', label: 'Usage', icon: Gauge },
      { id: 'affiliate-credentials', label: 'External Credentials', icon: Wallet },
      { id: 'billing', label: 'Billing', icon: CreditCard },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
]

const TAB_TITLES: Record<DashboardTab, string> = {
  command: 'Growth Command Center',
  opportunities: 'Opportunity Ledger',
  ask: 'Ask Growth Engine',
  autopilot: 'Autopilot',
  keywords: 'Keyword Verdicts',
  competitors: 'Counterattack',
  'content-strategy': 'Content Strategy',
  analytics: 'Rankings Ledger',
  revenue: 'Where Traffic Pays',
  'generate-article': 'Write From Intelligence',
  'content-brief': 'Content Pipeline',
  calendar: 'Content Calendar',
  history: 'Articles',
  decay: 'Decay & Recovery',
  'ai-search-auditor': 'AI Search Auditor',
  'ai-visibility': 'AI Visibility',
  monetization: 'Monetization Engine',
  distribute: 'Repurpose & Distribute',
  'link-library': 'Link Library',
  'connected-sites': 'Connected Sites',
  'affiliate-campaigns': 'Affiliate Campaigns',
  'affiliate-credentials': 'External Payment Credentials',
  billing: 'Billing',
  editor: 'Editor',
  agency: 'Agency Ledger',
  reports: 'Client Reports',
  integrations: 'Integrations',
  usage: 'Usage',
  settings: 'Settings',
}

const TAB_DESCRIPTIONS: Record<DashboardTab, string> = {
  command: 'What should I do today? Ranked by revenue-aware impact',
  opportunities: 'Opportunity → content → visibility → revenue pipeline',
  ask: 'Action-oriented answers from your real workspace data',
  autopilot: 'Manual → assisted → smart → growth autopilot with guardrails',
  keywords: 'Intent, monetization, and revenue potential per keyword',
  competitors: 'Find gaps and execute a counterattack plan',
  'content-strategy': 'Topical authority, refreshes, and SERP gaps',
  analytics: 'Performance overview across your content library',
  revenue: 'SEO → traffic → clicks → estimated revenue',
  'generate-article': 'Create a new SEO-optimized article',
  'content-brief': 'Keyword → AI brief → article → affiliate → schedule',
  calendar: 'Plan, schedule and publish your content pipeline',
  history: 'Browse and manage your generated articles',
  decay: 'Detect declines and recover revenue',
  'ai-search-auditor': 'Audit crawl access, extraction, entities and citation readiness',
  'ai-visibility': 'Measure → explain → act on citation readiness',
  monetization: 'Match content with offers, placements, and CTAs',
  distribute: 'Native variants for social, email, and video',
  'link-library': 'Manage affiliate, product, tool, and resource links for AI content generation',
  'connected-sites': 'Manage WordPress and publishing destinations',
  'affiliate-campaigns': 'Commercial content clusters with real click tracking',
  'affiliate-credentials': 'Optional third-party payment credentials for your external business. BlogPilot subscription billing is managed separately through Polar.',
  billing: 'Plans, credits and payment methods',
  editor: 'Edit your article',
  agency: 'Clients, sites, team roles and invitations',
  reports: 'Branded client growth reports from real data',
  integrations: 'Connected services and their health',
  usage: 'Credits, limits and consumption',
  settings: 'Account, brand voice, appearance and danger zone',
}

function CreditsPill({ compact = false }: { compact?: boolean }) {
  const user = useAppStore((s) => s.user)
  if (!user) return null
  const credits = typeof user.credits === 'number' ? user.credits : 0
  const low = credits <= 5
  return (
    <div
      className={cn(
        'inline-flex items-center gap-2 rounded-lg border border-border bg-card text-foreground',
        compact ? 'px-2.5 py-1' : 'w-full px-3 py-2',
      )}
      title={`${credits} generation credits available`}
    >
      <Zap className={cn('shrink-0 text-brand', compact ? 'size-3.5' : 'size-4')} />
      {!compact && (
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Credits</span>
          <span className="text-sm font-bold tabular-nums">{credits}</span>
        </div>
      )}
      {compact && <span className="text-xs font-bold tabular-nums">{credits}</span>}
      {!compact && low && <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400">Low</span>}
    </div>
  )
}

function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const navigateDeep = useAppStore((s) => s.navigateDeep)
  const setDashboardTab = useAppStore((s) => s.setDashboardTab)
  const openEditor = useAppStore((s) => s.openEditor)
  const [q, setQ] = useState('')
  const [results, setResults] = useState<{
    articles: Array<{ id: string; title: string }>;
    opportunities: Array<{ id: string; title: string }>;
    competitors: Array<{ id: string; domain: string }>;
    campaigns: Array<{ id: string; name: string; productName: string | null }>;
    sites: Array<{ id: string; name: string }>;
    keywords: string[];
  } | null>(null)
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    if (!open) { setQ(''); setResults(null); return }
  }, [open ])

  useEffect(() => {
    const query = q.trim()
    if (query.length < 2) { setResults(null); setSearching(false); return }
    setSearching(true)
    const t = setTimeout(async () => {
      try {
        const c = new AbortController()
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal: c.signal })
        const json = await res.json()
        if (res.ok && json.ok) setResults(json.data)
      } catch { /* keep previous results */ }
      finally { setSearching(false) }
    }, 220)
    return () => clearTimeout(t)
  }, [q, open])

  const go = (tab: DashboardTab) => {
    setDashboardTab(tab)
    onOpenChange(false)
  }
  const navItems = NAV_GROUPS.flatMap((g) => g.items).filter((i) => i.label.toLowerCase().includes(q.trim().toLowerCase()))
  const hasResults = results && (results.articles.length + results.opportunities.length + results.competitors.length + results.campaigns.length + results.sites.length + results.keywords.length) > 0

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Search pages, articles, keywords, opportunities…" value={q} onValueChange={setQ} />
      <CommandList>
        <CommandEmpty>{searching ? 'Searching your workspace…' : 'No results found.'}</CommandEmpty>
        {hasResults && results && (
          <CommandGroup heading="Workspace">
            {results.articles.map((a) => (
              <CommandItem key={`a-${a.id}`} className="gap-3" onSelect={() => { openEditor(a.id); onOpenChange(false) }}>
                <Clock className="size-4 shrink-0 text-muted-foreground" />
                <span className="truncate">{a.title}</span>
              </CommandItem>
            ))}
            {results.opportunities.map((o) => (
              <CommandItem key={`o-${o.id}`} className="gap-3" onSelect={() => { navigateDeep({ tab: 'opportunities', opportunity: o.id }); onOpenChange(false) }}>
                <Goal className="size-4 shrink-0 text-muted-foreground" />
                <span className="truncate">{o.title}</span>
              </CommandItem>
            ))}
            {results.keywords.map((k) => (
              <CommandItem key={`k-${k}`} className="gap-3" onSelect={() => { navigateDeep({ tab: 'keywords', keyword: k }); onOpenChange(false) }}>
                <KeyRound className="size-4 shrink-0 text-muted-foreground" />
                <span className="truncate">{k}</span>
              </CommandItem>
            ))}
            {results.competitors.map((c) => (
              <CommandItem key={`c-${c.id}`} className="gap-3" onSelect={() => { navigateDeep({ tab: 'competitors', competitor: c.domain }); onOpenChange(false) }}>
                <Swords className="size-4 shrink-0 text-muted-foreground" />
                <span className="truncate">{c.domain}</span>
              </CommandItem>
            ))}
            {results.campaigns.map((c) => (
              <CommandItem key={`m-${c.id}`} className="gap-3" onSelect={() => { navigateDeep({ tab: 'affiliate-campaigns', campaign: c.id }); onOpenChange(false) }}>
                <Megaphone className="size-4 shrink-0 text-muted-foreground" />
                <span className="truncate">{c.productName ?? c.name}</span>
              </CommandItem>
            ))}
            {results.sites.map((s) => (
              <CommandItem key={`s-${s.id}`} className="gap-3" onSelect={() => { go('connected-sites') }}>
                <Globe className="size-4 shrink-0 text-muted-foreground" />
                <span className="truncate">{s.name}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        <CommandGroup heading="Navigate">
          {navItems.map((item) => (
            <CommandItem key={item.id} onSelect={() => go(item.id)} className="gap-3">
              <item.icon className="size-4 text-muted-foreground" />
              {item.label}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading="Actions">
          <CommandItem onSelect={() => go('generate-article')} className="gap-3">
            <PenTool className="size-4 text-muted-foreground" /> New article
          </CommandItem>
          <CommandItem onSelect={() => go('autopilot')} className="gap-3">
            <Bot className="size-4 text-muted-foreground" /> Review autopilot approvals
          </CommandItem>
          <CommandItem onSelect={() => go('connected-sites')} className="gap-3">
            <Globe className="size-4 text-muted-foreground" /> Sync Search Console
          </CommandItem>
          <CommandItem onSelect={() => go('billing')} className="gap-3">
            <Zap className="size-4 text-muted-foreground" /> Upgrade plan
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  )
}

const NAV_COLLAPSE_KEY = 'bp_nav_collapsed_groups'

function readCollapsedGroups(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(NAV_COLLAPSE_KEY)
    if (raw) return JSON.parse(raw) as Record<string, boolean>
  } catch { /* ignore */ }
  return {}
}

function SidebarContent({
  collapsed,
  onNavigate,
  onMobileClose,
}: {
  collapsed: boolean
  onNavigate: (tab: DashboardTab) => void
  onMobileClose?: () => void
}) {
  const { currentDashboardTab, toggleSidebar } = useAppStore()
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(() => {
    if (typeof window === 'undefined') return {}
    return readCollapsedGroups()
  })
  const toggleGroup = (label: string) => {
    setCollapsedGroups((prev) => {
      const next = { ...prev, [label]: !prev[label] }
      try { localStorage.setItem(NAV_COLLAPSE_KEY, JSON.stringify(next)) } catch { /* ignore */ }
      return next
    })
  }
  const handleNav = (tab: DashboardTab) => {
    onNavigate(tab)
    onMobileClose?.()
  }
  const renderNavItem = (item: NavItem) => {
    const Icon = item.icon
    const isActive = currentDashboardTab === item.id
    const button = (
      <button
        key={item.id}
        onClick={() => handleNav(item.id)}
        aria-current={isActive ? 'page' : undefined}
        title={collapsed ? item.label : undefined}
        className={cn(
          'bp-nav-item group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          collapsed && 'justify-center px-2',
          isActive
            ? 'bg-brand/[0.1] font-semibold text-foreground'
            : 'text-muted-foreground hover:-translate-y-0.5 hover:bg-muted/70 hover:text-foreground active:scale-[0.985]',
        )}
      >
        {isActive && (
          <motion.span layoutId="dashboard-active-surface" aria-hidden className="absolute inset-0 rounded-xl border border-brand/30 bg-brand/[0.08] shadow-[0_10px_30px_-20px_rgba(var(--brand),.55)]" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />
        )}
        {isActive && !collapsed && (
          <motion.span layoutId="dashboard-active-rail" aria-hidden className="absolute left-0 top-1/2 z-10 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-brand" transition={{ type: 'spring', stiffness: 420, damping: 30 }} />
        )}
        <Icon className={cn('relative z-10 size-[18px] shrink-0', isActive ? 'text-brand' : 'text-muted-foreground group-hover:text-foreground')} aria-hidden />
        {!collapsed && (
          <>
            <span className="relative z-10 truncate text-[13px]">{item.label}</span>
            {item.hint ? (
              <kbd className="relative z-10 ml-auto hidden shrink-0 rounded-[3px] border border-white/10 px-1.5 py-0.5 font-mono text-[9px] font-medium tracking-wide text-white/35 lg:inline">
                {item.hint}
              </kbd>
            ) : null}
          </>
        )}
      </button>
    )
    if (collapsed) {
      return (
        <Tooltip key={item.id}>
          <TooltipTrigger asChild>{button}</TooltipTrigger>
          <TooltipContent side="right" sideOffset={8}>{item.label}</TooltipContent>
        </Tooltip>
      )
    }
    return button
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Sticky top branding */}
      <div className={cn('sticky top-0 z-10 border-b border-border/70 bg-card/92 backdrop-blur-xl', collapsed ? 'px-2 py-4' : 'px-4 py-4')}>
        <div className={cn('flex items-center gap-3', collapsed && 'justify-center')}>
          <div className="bp-sidebar-logo relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[14px] text-[11px] font-black leading-none" aria-hidden>
            <span className="absolute inset-[1px] rounded-[13px] ring-1 ring-inset ring-white/15" />
            <span className="relative">BP</span>
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate font-display text-[17px] font-bold tracking-tight">
                BlogPilot<span className="text-brand">.</span>
              </p>
              <p className="truncate font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                Growth OS · Workspace
              </p>
            </div>
          )}
        </div>
        {!collapsed && (
          <>
            <div className="mt-3">
              <SiteSwitcher collapsed={false} />
            </div>
            {onMobileClose && (
              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => handleNav('ask')}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-brand/20 bg-brand/[0.07] px-3 py-2.5 text-[12px] font-semibold text-brand transition-colors hover:bg-brand/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <MessageCircleQuestion className="size-4 text-brand" aria-hidden /> Ask AI
                </button>
              </div>
            )}
          </>
        )}
        {collapsed && (
          <div className="mt-3 flex justify-center">
            <SiteSwitcher collapsed />
          </div>
        )}
      </div>
      {/* Independently scrollable grouped navigation */}
      <ScrollArea className="sidebar-scroll min-h-0 flex-1 py-3">
        <nav aria-label="Workspace navigation" className="flex flex-col gap-4 px-3 pb-2">
          {NAV_GROUPS.map((group) => {
            const isCollapsed = Boolean(collapsedGroups[group.label])
            const hasActive = group.items.some((i) => i.id === currentDashboardTab)
            return (
              <div key={group.label}>
                {!collapsed ? (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.label)}
                    aria-expanded={!isCollapsed}
                    aria-label={`${group.label} section${isCollapsed ? ' (collapsed)' : ''}`}
                    className="mb-1.5 flex w-full items-center gap-1 rounded px-3 py-1 text-left font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="flex-1 truncate">{group.label}</span>
                    {hasActive && !isCollapsed && <span className="size-1.5 rounded-full bg-brand" aria-hidden />}
                    <ChevronDown className={cn('size-3.5 transition-transform duration-200', isCollapsed && '-rotate-90')} aria-hidden />
                  </button>
                ) : (
                  <div className="mx-auto mb-2 h-px w-6 bg-border/60" aria-hidden />
                )}
                {(!isCollapsed || collapsed) && (
                  <div className="flex flex-col gap-0.5">{group.items.map(renderNavItem)}</div>
                )}
              </div>
            )
          })}
        </nav>
      </ScrollArea>
      {/* Compact workspace utility footer */}
      <div className={cn('shrink-0 border-t border-border bg-transparent px-3 py-2.5', collapsed && 'px-2')}>
        <Button variant="ghost" onClick={toggleSidebar} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} className={cn('w-full rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground', collapsed && 'px-2')} size={collapsed ? 'icon' : 'sm'}>
          {collapsed ? <ChevronsRight className="size-4" /> : <><ChevronsLeft className="size-4" /><span className="ml-1">Collapse</span></>}
        </Button>
      </div>
    </div>
  )
}

const NUDGE_KEY = 'bp_nudge_dismissed'
const NUDGE_SNOOZE_DAYS = 14
let nudgeListeners: (() => void)[] = []
function subscribeNudge(listener: () => void) {
  nudgeListeners.push(listener)
  return () => { nudgeListeners = nudgeListeners.filter((fn) => fn !== listener) }
}
function readNudge(): boolean {
  // Dismissal snoozes for 14 days (timestamp) — legacy permanent '1' still honored.
  try {
    const raw = localStorage.getItem(NUDGE_KEY)
    if (raw === '1') return true
    const ts = Number(raw)
    if (Number.isFinite(ts) && ts > 0) {
      return Date.now() - ts < NUDGE_SNOOZE_DAYS * 86_400_000
    }
  } catch { /* ignore */ }
  return false
}
function notifyNudge() { nudgeListeners.forEach((fn) => fn()) }

function MainContent({ onOpenPalette, onOpenShortcuts, hideHeader = false }: { onOpenPalette: () => void; onOpenShortcuts: () => void; hideHeader?: boolean }) {
  const { currentDashboardTab, user, setDashboardTab, currentArticleId } = useAppStore()
  const pageTitle = TAB_TITLES[currentDashboardTab] || 'Dashboard'
  const groupLabel = NAV_GROUPS.find((g) => g.items.some((i) => i.id === currentDashboardTab))?.label
  const isEditor = currentDashboardTab === 'editor'
  const nudgeDismissed = useSyncExternalStore(subscribeNudge, readNudge, () => false)
  const dismissNudge = () => {
    try { localStorage.setItem(NUDGE_KEY, String(Date.now())) } catch {}
    notifyNudge()
  }

  const renderTab = () => {
    switch (currentDashboardTab) {
      case 'command': return <GrowthCommandCenter />
      case 'opportunities': return <GrowthOpportunitiesBoard />
      case 'ask': return <AskEnginePage />
      case 'autopilot': return <AutopilotPage />
      case 'keywords': return <KeywordIntelligencePage />
      case 'competitors': return <CompetitorCounterattackPage />
      case 'content-strategy': return <ContentStrategyPage />
      case 'analytics': return <RankingsPage />
      case 'revenue': return <RevenueAnalyticsPage />
      case 'generate-article': return <GenerateArticlePage />
      case 'content-brief': return <ContentBriefPage />
      case 'calendar': return <ContentCalendarPage />
      case 'history': return <HistoryPage />
      case 'decay': return <ContentDecayPage />
      case 'ai-search-auditor': return <AiSearchAuditorPage />
      case 'ai-visibility': return <AiVisibilityPage />
      case 'monetization': return <MonetizationEnginePage />
      case 'distribute': return <DistributePage />
      case 'link-library': return <LinkLibraryPage />
      case 'connected-sites': return <ConnectedSitesPage />
      case 'affiliate-credentials': return <PaymentCredentialsPage />
      case 'affiliate-campaigns': return <AffiliateCampaignsPage />
      case 'billing': return <BillingPage />
      case 'agency': return <AgencyPage />
      case 'reports': return <ReportsPage />
      case 'integrations': return <IntegrationsPage />
      case 'usage': return <UsagePage />
      case 'settings': return <SettingsPage />
      case 'editor': return <EditorPage articleId={currentArticleId} />
      default: return <GrowthCommandCenter />
    }
  }

  const isPro = user?.subscription?.plan === 'pro' || user?.subscription?.plan === 'agency' || user?.subscription?.plan === 'enterprise'
  const showNudge = !isPro && !nudgeDismissed && currentDashboardTab !== 'billing' && currentDashboardTab !== 'editor'

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {!hideHeader && (
      <header className="bp-command-topbar topbar-hairline sticky top-0 z-10 border-b border-border/70 bg-background/72 backdrop-blur-xl supports-[backdrop-filter]:bg-background/60">
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Page context — breadcrumb hierarchy: Group / Page title */}
          <div className="flex min-w-0 items-center gap-2" aria-label="Breadcrumb">
            {groupLabel && (
              <>
                <span className="hidden shrink-0 text-[13px] font-medium text-muted-foreground lg:inline" aria-hidden>
                  {groupLabel}
                </span>
                <ChevronRight className="hidden size-3.5 shrink-0 text-muted-foreground/50 lg:inline" aria-hidden />
              </>
            )}
            <h1 className="truncate text-[17px] font-bold tracking-tight text-foreground sm:text-lg" title={TAB_DESCRIPTIONS[currentDashboardTab] || pageTitle}>{pageTitle}</h1>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              onClick={onOpenPalette}
              className="hidden items-center gap-2 rounded-md border border-border/80 bg-card/80 px-3 py-1.5 text-xs font-medium text-muted-foreground transition-all hover:border-brand/30 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex"
              aria-label="Search workspace"
            >
              <Search className="size-3.5" aria-hidden />
              <span className="hidden 2xl:inline">Search workspace</span>
              <kbd className="ml-1 hidden rounded-[3px] border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-wide text-muted-foreground lg:inline">
                ⌘K
              </kbd>
            </button>
            <button
              onClick={() => setDashboardTab('ask')}
              className="hidden items-center gap-1.5 rounded-md border border-brand/15 bg-brand/[0.06] px-3 py-1.5 text-xs font-semibold text-brand-strong transition-all hover:border-brand/30 hover:bg-brand/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:inline-flex"
              aria-label="Ask AI"
            >
              <MessageCircleQuestion className="size-3.5" aria-hidden />
              <span>Ask AI</span>
            </button>
            <button
              onClick={onOpenShortcuts}
              className="hidden size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:inline-flex"
              aria-label="Keyboard shortcuts (press ?)"
              title="Keyboard shortcuts (?)"
            >
              <Keyboard className="size-4" aria-hidden />
            </button>
            <button
              onClick={() => setDashboardTab('generate-article')}
              className="btn-brand inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-brand/30 transition-all hover:shadow-md hover:shadow-brand/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]"
              aria-label="Create a new article"
            >
              <Plus className="size-3.5" aria-hidden />
              <span className="hidden md:inline">New article</span>
              <span className="md:hidden">New</span>
            </button>
            <span className="mx-0.5 hidden h-5 w-px bg-border lg:block" aria-hidden />
            <div className="hidden lg:block"><CreditsPill compact /></div>
            <NotificationsBell />
            <button
              type="button"
              onClick={() => setDashboardTab('settings')}
              className="grid size-9 shrink-0 place-items-center rounded-lg border border-transparent text-muted-foreground transition-colors hover:border-border hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Account settings"
              title="Account settings"
            >
              <Settings className="size-4" aria-hidden />
            </button>
          </div>
        </div>
      </header>
      )}

      <div className="main-scroll flex-1 overflow-y-auto overscroll-contain">
        <div className={cn('bp-command-page-wrap mx-auto w-full max-w-6xl', isEditor ? 'p-0' : 'px-4 py-5 sm:px-6 sm:py-7')}>
          {showNudge && (
            <div className="mb-5 flex gap-2">
              <div className="flex-1"><ProNudge onUpgrade={() => setDashboardTab('billing')} /></div>
              <Button variant="ghost" size="icon" onClick={dismissNudge} aria-label="Dismiss upgrade suggestion" className="size-8 shrink-0 text-muted-foreground">
                <X className="size-4" />
              </Button>
            </div>
          )}
          <AnimatePresence mode="wait">
            <motion.div
              key={currentDashboardTab}
              initial={{ opacity: 0, y: 8, rotateX: 0.8 }}
              animate={{ opacity: 1, y: 0, rotateX: 0 }}
              exit={{ opacity: 0, y: -6, rotateX: -0.5 }}
              transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              className="bp-dashboard-content dashboard-modern-ui"
              style={{ transformPerspective: 1400 }}
            >
              {renderTab()}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}

export default function Dashboard() {
  const { isSidebarOpen, currentDashboardTab, setDashboardTab, user } = useAppStore()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [isMobile, setIsMobile] = useState(false)
  const [authChecking, setAuthChecking] = useState(true)
  const [authError, setAuthError] = useState<string | null>(null)
  const [authAttempt, setAuthAttempt] = useState(0)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768)
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [])

  // Keyboard shortcuts: Cmd/Ctrl+K palette, Cmd/Ctrl+B sidebar, plus
  // single-letter tab navigation matching the sidebar kbd hints.
  // Single keys never fire while typing or with a modifier held.
  useEffect(() => {
    const singles: Record<string, DashboardTab> = {
      c: 'command',
      o: 'opportunities',
      g: 'generate-article',
      h: 'history',
      a: 'analytics',
      s: 'content-strategy',
      l: 'link-library',
    }
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((v) => !v)
        return
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault()
        useAppStore.getState().toggleSidebar()
        return
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target as HTMLElement | null
      const typing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)
      if (typing) return
      if (e.key === '?') {
        e.preventDefault()
        setShortcutsOpen(true)
        return
      }
      const tab = singles[e.key.toLowerCase()]
      if (tab) {
        e.preventDefault()
        useAppStore.getState().setDashboardTab(tab)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  useEffect(() => {
    useAppStore.getState().syncFromUrl()
    // Back/forward buttons follow tab history (deep links stay shareable).
    const onPop = () => useAppStore.getState().syncFromUrl()
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  // In-app query navigation (router.push, links, address-bar edits) must
  // also switch tabs — App Router does not remount on same-page ?tab= or
  // /dashboard/<tab> changes, so watch both explicitly.
  const tabParam = useSearchParams().get('tab')
  const pathname = usePathname()
  useEffect(() => {
    if (tabParam) useAppStore.getState().syncFromUrl()
  }, [tabParam])
  useEffect(() => {
    if (pathname?.startsWith('/dashboard')) useAppStore.getState().syncFromUrl()
  }, [pathname])

  useEffect(() => {
    let cancelled = false
    let timedOut = false
    const controller = new AbortController()
    const timeoutId = window.setTimeout(() => {
      timedOut = true
      controller.abort()
    }, 12_000)

    const restoreSession = async () => {
      setAuthError(null)
      try {
        const res = await fetch('/api/auth/me', {
          signal: controller.signal,
          cache: 'no-store',
        })
        if (cancelled) return

        if (res.status === 401) {
          window.location.replace('/login')
          return
        }
        if (!res.ok) {
          setAuthError(
            res.status === 429
              ? 'The workspace is receiving too many requests. Please wait briefly and retry.'
              : `The account service could not verify your session (HTTP ${res.status}). Please retry.`,
          )
          return
        }

        const json = await res.json()
        if (cancelled) return
        if (!json?.user) {
          window.location.replace('/login')
          return
        }

        // Preserve the requested tab: session restore must never
        // override an explicit ?tab= deep link (see syncFromUrl).
        if (!useAppStore.getState().user) {
          useAppStore.getState().restoreSession(json.user)
        }
      } catch {
        if (!cancelled) {
          setAuthError(
            timedOut
              ? 'Session verification took too long. Your browser is still connected; retry the check to open the workspace.'
              : 'The account service could not be reached. Check your connection and retry.',
          )
        }
      } finally {
        window.clearTimeout(timeoutId)
        if (!cancelled) setAuthChecking(false)
      }
    }

    void restoreSession()
    return () => {
      cancelled = true
      window.clearTimeout(timeoutId)
      controller.abort()
    }
  }, [authAttempt])

  if (authChecking) {
    return (
      <div className="relative flex h-full min-h-0 w-full items-center justify-center overflow-hidden bg-background">
        <div role="status" aria-label="Loading workspace" className="relative flex flex-col items-center gap-5">
          <div className="font-display flex size-14 animate-pulse items-center justify-center rounded-2xl bg-brand text-2xl font-semibold text-white">
            B.
          </div>
          <div className="h-1 w-36 overflow-hidden rounded-full bg-muted">
            <motion.div className="h-full w-1/3 rounded-full bg-foreground" animate={{ x: ['-120%', '320%'] }} transition={{ repeat: Infinity, duration: 1.1, ease: 'easeInOut' }} />
          </div>
          <p className="text-xs font-medium text-muted-foreground">Loading your workspace…</p>
        </div>
      </div>
    )
  }

  if (authError) {
    return (
      <div className="flex h-full min-h-0 w-full items-center justify-center bg-background px-4">
        <div role="alert" className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-sm">
          <h1 className="text-lg font-semibold text-foreground">Unable to verify your session</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{authError}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button onClick={() => {
              setAuthError(null)
              setAuthChecking(true)
              setAuthAttempt((attempt) => attempt + 1)
            }}>
              Retry
            </Button>
            <Button variant="outline" onClick={() => window.location.assign('/login')}>
              Go to sign in
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <MotionConfig reducedMotion="user">
    <div className="app-backdrop blogpilot-command-shell dashboard-glass-app bp-2027-workspace relative isolate flex h-full min-h-0 w-full max-w-none overflow-hidden">
      <motion.div aria-hidden className="pointer-events-none absolute -right-24 -top-24 z-0 size-80 rounded-full bg-cyan-400/10 blur-3xl" animate={{ x: [0, 22, -8, 0], y: [0, -14, 12, 0], scale: [1, 1.08, 0.96, 1] }} transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }} />
      <motion.div aria-hidden className="pointer-events-none absolute -bottom-32 left-[28%] z-0 size-96 rounded-full bg-violet-500/[0.07] blur-3xl" animate={{ x: [0, -30, 18, 0], y: [0, 16, -10, 0], scale: [1, 0.94, 1.06, 1] }} transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut', delay: 1.5 }} />
      <a href="#workspace-main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-foreground focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-background">
        Skip to workspace content
      </a>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      {isMobile ? (
        <div className="flex flex-1 flex-col overflow-hidden">
          <header className="bp-command-topbar topbar-hairline sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-background/95 px-4 py-3 backdrop-blur">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="shrink-0">
                  <Menu className="size-5" />
                  <span className="sr-only">Open menu</span>
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="bp-mobile-nav-glass w-72 border-border bg-background/70 p-0">
                <SheetTitle className="sr-only">Workspace navigation</SheetTitle>
                <SidebarContent collapsed={false} onNavigate={(tab) => { setDashboardTab(tab); setMobileOpen(false) }} onMobileClose={() => setMobileOpen(false)} />
              </SheetContent>
            </Sheet>
            <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold leading-tight tracking-tight">{TAB_TITLES[currentDashboardTab] || 'Dashboard'}</p>
                <p className="truncate text-[11px] leading-tight text-muted-foreground">Workspace</p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button onClick={() => setPaletteOpen(true)} className="flex size-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Search workspace">
                  <Search className="size-4" />
                </button>
                <button onClick={() => setDashboardTab('generate-article')} className="inline-flex size-8 items-center justify-center rounded-lg bg-brand text-white transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Create a new article">
                  <Plus className="size-4" />
                </button>
              </div>
            </div>
          </header>
          <MainContent onOpenPalette={() => setPaletteOpen(true)} onOpenShortcuts={() => setShortcutsOpen(true)} hideHeader />
        </div>
      ) : (
        <>
          <motion.aside
            aria-label="Workspace navigation"
            className={cn(
              'bp-workspace-sidebar relative z-20 flex h-full shrink-0 flex-col overflow-hidden border-r transition-[width] duration-200 ease-out',
              isSidebarOpen ? 'w-[252px]' : 'w-[76px]',
            )}
          >
            <SidebarContent collapsed={!isSidebarOpen} onNavigate={(tab) => setDashboardTab(tab)} />
          </motion.aside>

          <main id="workspace-main" className="relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden" tabIndex={-1}>
            <MainContent onOpenPalette={() => setPaletteOpen(true)} onOpenShortcuts={() => setShortcutsOpen(true)} />
          </main>
        </>
      )}
    </div>
    </MotionConfig>
  )
}
