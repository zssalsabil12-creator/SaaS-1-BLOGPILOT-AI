'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { useCurrentYear } from '@/hooks/use-hydration-safe-time'
import { motion, AnimatePresence, useScroll, useSpring, useTransform } from 'framer-motion'
import { Button } from '@/components/ui/button'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import {
  Search,
  Newspaper,
  Link2,
  Send,
  Gauge,
  ShieldCheck,
  ArrowRight,
  ArrowUpRight,
  Check,
  Menu,
  X,
  PenLine,
  type LucideIcon,
} from 'lucide-react'
import { ALL_TOOLS } from '@/lib/free-tools/tool-registry'
import type { ToolDefinition, ToolCategory } from '@/lib/free-tools/types'

const fadeUp = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-64px' },
  transition: { duration: 0.55, ease: 'easeOut' as const },
}

const CATEGORY_LABEL: Record<ToolCategory, string> = {
  seo: 'SEO',
  content: 'Content',
  'technical-seo': 'Technical',
  'structured-data': 'Schema',
  developer: 'Developer',
  text: 'Text',
  keywords: 'Keywords',
  'internal-linking': 'Linking',
  analysis: 'Analysis',
  ai: 'AI',
  geo: 'GEO',
  affiliate: 'Affiliate',
}

const TOOL_SPOTLIGHT = [
  'seo-page-audit',
  'keyword-gap-analyzer',
  'ai-content-detector',
  'page-speed-checker',
  'index-status-checker',
  'anchor-text-analyzer',
  'ai-entity-graph',
  'sitemap-analyzer',
]

const spotlightTools: ToolDefinition[] = TOOL_SPOTLIGHT.map((slug) =>
  ALL_TOOLS.find((t) => t.slug === slug),
).filter((t): t is ToolDefinition => Boolean(t))

function Kicker({ children, centered = false }: { children: React.ReactNode; centered?: boolean }) {
  return (
    <p className={`kicker flex items-center gap-0 ${centered ? 'justify-center' : ''}`}>
      <span className="kicker-mark" aria-hidden />
      {children}
    </p>
  )
}

function SectionHeader({
  kicker,
  title,
  lede,
}: {
  kicker: string
  title: React.ReactNode
  lede?: string
}) {
  return (
    <motion.div {...fadeUp} className="max-w-3xl">
      <Kicker>{kicker}</Kicker>
      <h2 className="font-display mt-4 text-3xl font-semibold leading-[1.1] tracking-tight text-balance md:text-[2.75rem]">
        {title}
      </h2>
      {lede && <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground md:text-lg">{lede}</p>}
    </motion.div>
  )
}

function BrandMark({ inverted = false }: { inverted?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span
        className={`font-display flex h-8 w-8 items-center justify-center rounded-[0.65rem] text-[1.15rem] font-semibold leading-none shadow-[0_6px_18px_-8px_rgb(15_118_110/0.7)] ${
          inverted ? 'bg-background text-foreground border border-border' : 'bg-gradient-to-br from-[#1D4B37] via-[#1D4B37] to-[#2F6B4C] text-white'
        }`}
      >
        B.
      </span>
      <span className="text-[17px] font-bold tracking-tight">
        BlogPilot<span className="text-gradient-soft">.</span>
      </span>
    </span>
  )
}

function FilingDeskMockup() {
  const sceneRef = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: sceneRef, offset: ['start end', 'end start'] })
  const rotateX = useSpring(useTransform(scrollYProgress, [0, 0.5, 1], [8, 0, -7]), { stiffness: 70, damping: 20 })
  const rotateY = useSpring(useTransform(scrollYProgress, [0, 0.5, 1], [-4, 0, 4]), { stiffness: 70, damping: 20 })
  const y = useSpring(useTransform(scrollYProgress, [0, 1], [52, -34]), { stiffness: 75, damping: 22 })
  const scale = useSpring(useTransform(scrollYProgress, [0, 0.5, 1], [0.96, 1, 0.985]), { stiffness: 75, damping: 22 })
  const checks = [
    { label: 'Title tag · 58 characters', ok: true },
    { label: '14 headings · one H1', ok: true },
    { label: '9 verified sources cited', ok: true },
    { label: '2 images missing alt text', ok: false },
  ]
  return (
    <div ref={sceneRef} className="bp-3d-scene relative mx-auto mt-14 max-w-5xl md:mt-20">
      {/* glow under mockup */}
      <div aria-hidden className="absolute -inset-x-8 -top-8 bottom-0 -z-10">
        <div className="absolute left-1/2 top-0 h-64 w-[42rem] max-w-full -translate-x-1/2 rounded-full bg-gradient-to-r from-[#1D4B37]/20 via-[#2F6B4C]/20 to-[#2F6B4C]/20 blur-[80px]" />
      </div>
      {/* floating pills */}
      <div aria-hidden className="absolute -left-4 top-16 z-10 hidden lg:block animate-float-slow">
        <div className="glass-strong flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold shadow-lg">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <Check className="h-3.5 w-3.5" strokeWidth={3} />
          </span>
          Live SERP synced
        </div>
      </div>
      <div aria-hidden className="absolute -right-4 bottom-16 z-10 hidden lg:block animate-float-slower">
        <div className="glass-strong flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 shadow-lg">
          <span className="tnum font-display text-xl font-bold">94</span>
          <span className="text-[11px] leading-tight text-muted-foreground">SEO score<br />Ready to file</span>
        </div>
      </div>
      <motion.div
        initial={{ opacity: 0, y: 32 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.25, ease: 'easeOut' }}
        style={{ rotateX, rotateY, y, scale }}
        className="hero-ring bp-3d-card overflow-hidden rounded-2xl border border-border bg-card text-left"
      >
        {/* Window chrome */}
        <div className="flex items-center gap-3 border-b border-border bg-muted/40 px-4 py-2.5">
          <div className="flex gap-1.5" aria-hidden>
            <span className="h-2.5 w-2.5 rounded-full bg-foreground/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-foreground/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-foreground/15" />
          </div>
          <div className="mx-auto hidden rounded-md border border-border bg-card px-4 py-1 font-mono text-[11px] text-muted-foreground sm:block">
            app.blogpilot.ai/filing-desk
          </div>
          <span className="ml-auto rounded border border-border bg-card px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-muted-foreground sm:ml-0">
            Draft saved
          </span>
        </div>

        <div className="grid md:grid-cols-[200px_1fr_250px]">
          {/* Sidebar */}
          <div className="hidden border-r border-border p-3 md:block">
            <nav className="space-y-0.5 text-[13px]">
              {['Overview', 'Filing desk', 'Sources', 'Link library', 'History'].map((item, i) => (
                <div
                  key={item}
                  className={`rounded-md px-2.5 py-1.5 ${
                    i === 1
                      ? 'bg-foreground font-semibold text-background'
                      : 'text-muted-foreground'
                  }`}
                >
                  {item}
                </div>
              ))}
            </nav>
            <div className="mt-4 rounded-md border border-border p-2.5">
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Credits</p>
              <p className="tnum mt-0.5 text-lg font-bold">248</p>
            </div>
          </div>

          {/* Document */}
          <div className="min-w-0 p-5 md:p-7">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brand">
              Draft · 2,340 words · EN
            </p>
            <p className="font-display mt-2 text-2xl font-semibold leading-snug tracking-tight md:text-[1.7rem]">
              The 2026 guide to affiliate SEO: earn links, not penalties
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              By M. Chen · Edited 4 min ago · 11 min read
            </p>
            <div className="mt-5 space-y-2.5" aria-hidden>
              <div className="h-2 w-full rounded bg-foreground/10" />
              <div className="h-2 w-full rounded bg-foreground/10" />
              <div className="h-2 w-11/12 rounded bg-foreground/10" />
              <div className="h-2 w-full rounded bg-foreground/[0.07]" />
              <div className="h-2 w-10/12 rounded bg-foreground/[0.07]" />
              <div className="mt-4 border-l-2 border-brand pl-3 font-mono text-[11px] leading-relaxed text-muted-foreground">
                [9] Backlinko CTR study, 2026 — cited
                <br />
                [10] Google Search Central, site reputation — cited
              </div>
              <div className="h-2 w-full rounded bg-foreground/[0.07]" />
              <div className="h-2 w-8/12 rounded bg-foreground/[0.07]" />
            </div>
            <div className="mt-5 flex flex-wrap gap-1.5">
              {['affiliate-seo', 'link-earning', 'eeat'].map((k) => (
                <span key={k} className="rounded border border-border bg-muted/60 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                  #{k}
                </span>
              ))}
            </div>
          </div>

          {/* Pre-flight rail */}
          <div className="border-t border-border bg-muted/30 p-4 md:border-l md:border-t-0 md:p-5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              Pre-flight check
            </p>
            <ul className="mt-3 space-y-2">
              {checks.map((c) => (
                <li key={c.label} className="flex items-start gap-2 text-xs leading-snug">
                  <span
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                      c.ok ? 'bg-foreground text-background' : 'border border-brand text-brand'
                    }`}
                  >
                    <Check className="h-2.5 w-2.5" strokeWidth={3} />
                  </span>
                  <span className={c.ok ? 'text-foreground' : 'text-muted-foreground'}>{c.label}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 rounded-lg border border-border bg-card p-3">
              <div className="flex items-baseline justify-between">
                <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Score</span>
                <span className="tnum font-display text-2xl font-semibold">94<span className="text-sm text-muted-foreground">/100</span></span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full w-[94%] rounded-full bg-foreground" />
              </div>
              <p className="mt-2 text-[11px] font-medium text-muted-foreground">Ready to file</p>
            </div>
            <div className="mt-3 flex h-9 items-center justify-center gap-1.5 rounded-md bg-foreground text-[13px] font-semibold text-background">
              File to WordPress <ArrowRight className="h-3.5 w-3.5" />
            </div>
          </div>
        </div>
      </motion.div>
      <p className="mt-4 text-center font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
        Fig. 01 — The filing desk: brief → draft → pre-flight → publish
      </p>
    </div>
  )
}

export function LandingPage() {
  const [mobileOpen, setMobileOpen] = useState(false)
  // Hydration-safe © year: deterministic 2026 during SSR + hydration (passing
  // lint's set-state-in-effect rule), real year after mount.
  const copyrightYear = useCurrentYear(2026)

  const features: { icon: LucideIcon; title: string; description: string }[] = [
    {
      icon: Search,
      title: 'Live SERP research',
      description: 'Every brief starts from current search results — intent, gaps, and the subtopics ranking pages actually cover',
    },
    {
      icon: Newspaper,
      title: 'Drafts with sources',
      description: 'Structured articles with claim-level citations and an evidence-first review step designed to reduce unsupported claims and questionable references',
    },
    {
      icon: Link2,
      title: 'Affiliate links, handled',
      description: 'Your programs and disclosures are woven in with correct anchors — tracked from first click to commission',
    },
    {
      icon: Send,
      title: 'One-click filing',
      description: 'Ship formatted drafts to WordPress, Ghost, Blogger, or any webhook endpoint. Tags, slugs, and images included',
    },
    {
      icon: Gauge,
      title: 'Pre-flight scoring',
      description: 'A 0–100 on-page audit on every save — title, headings, depth, links, readability — with the next fix up first',
    },
    {
      icon: ShieldCheck,
      title: 'Credentials, locked down',
      description: 'Encrypted secrets, rate-limited APIs, validated inputs. Your sites and keys are treated like front-page assets',
    },
  ]

  const steps = [
    {
      n: '01',
      icon: Search,
      title: 'The research desk',
      description: 'Connect Search Console and pick a target. BlogPilot maps intent, competitors, and the exact gaps worth filling',
    },
    {
      n: '02',
      icon: PenLine,
      title: 'The writing desk',
      description: 'A complete draft lands in the filing desk — sourced, structured, scored. You edit, approve, or send back for rewrite',
    },
    {
      n: '03',
      icon: Send,
      title: 'The filing desk',
      description: 'File to your site in one click, then watch clicks and positions roll in. Winners get refreshed; losers get rewritten',
    },
  ]

  const outcomes = [
    {
      metric: '01',
      label: 'Research → publish',
      description: 'Move from search research and content briefs to reviewed, publish-ready articles inside one connected workflow',
    },
    {
      metric: '02',
      label: 'Evidence-first SEO',
      description: 'Keep source links, SEO checks, content structure, and review steps visible instead of relying on opaque generated output',
    },
    {
      metric: '03',
      label: 'Built for iteration',
      description: 'Track performance, refresh content, and turn detected SEO opportunities into concrete actions over time',
    },
  ]

  const plans = [
    {
      name: 'Starter',
      price: '$29',
      period: '/month',
      description: 'For a first site finding its beat',
      features: ['50 filed articles / month', '3 connected sites', 'Pre-flight scoring', 'Affiliate link support', 'Email support'],
      cta: 'Start with Starter',
      featured: false,
    },
    {
      name: 'Pro',
      price: '$79',
      period: '/month',
      description: 'For publishers running a weekly desk',
      features: [
        '200 filed articles / month',
        '15 connected sites',
        'SERP gap analysis',
        'Scheduled filing',
        'All affiliate programs',
        'Priority support',
      ],
      cta: 'Start with Pro',
      featured: true,
    },
    {
      name: 'Agency',
      price: '$199',
      period: '/month',
      description: 'For networks and client portfolios',
      features: [
        '2,000 filed articles / month',
        'Unlimited connected sites',
        'Autopilot refreshes',
        '9 content languages',
        'Full analytics suite',
        'Dedicated support',
      ],
      cta: 'Talk to us',
      featured: false,
    },
  ]

  const faqs = [
    {
      q: 'How is this different from an AI writer?',
      a: 'Writers produce words; BlogPilot runs a desk. It researches the live SERP first, cites real sources, scores the draft against on-page factors, and files it to your CMS. You approve every word before anything publishes.',
    },
    {
      q: 'Do I need a credit card for the free trial?',
      a: 'No. Every account starts with 10 free filing credits. When they run out, pick the plan that matches your publishing volume. Cancel anytime.',
    },
    {
      q: 'Are the free SEO tools really free?',
      a: 'Yes — research tools are free with no account required: audits, detectors, analyzers, generators, and checkers. Each tool links into the growth engine when you want automation.',
    },
    {
      q: 'Where can I publish?',
      a: 'WordPress via application passwords, Blogger, and any custom stack via webhook. Connect as many destinations as your plan allows.',
    },
  ]

  const navLinks = [
    { label: 'Platform', href: '#platform' },
    { label: 'Method', href: '#method' },
    { label: 'Free tools', href: '/free-tools' },
    { label: 'Pricing', href: '#pricing' },
  ]

  return (
    // overflow-x-clip: decorative aurora/glow blobs intentionally bleed
    // past section edges — clip (not hidden) so sticky/fixed descendants
    // keep working while no horizontal scrollbar ever appears.
    <div className="min-h-screen overflow-x-clip bg-background text-foreground">
      {/* ── Utility bar ── */}
      <div className="bg-foreground text-background relative overflow-hidden">
        <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-[#1D4B37]/40 via-transparent to-[#2F6B4C]/30" />
        <div className="relative mx-auto flex max-w-6xl items-center justify-center gap-2 px-4 py-2 text-center font-mono text-[11px] tracking-wide">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 animate-pulse-glow" aria-hidden />
          <span className="opacity-90">AUTUMN 2026 — IndexNow auto-filing is live on every plan</span>
          <Link href="/free-tools/indexnow-pinger" className="hidden underline underline-offset-2 hover:opacity-80 sm:inline">
            See it
          </Link>
        </div>
      </div>

      {/* ── Masthead ── */}
      <header className="sticky top-0 z-50 border-b border-border/80 glass">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="BlogPilot home">
            <BrandMark />
          </Link>
          <nav className="hidden items-center gap-7 md:flex">
            {navLinks.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="hidden items-center gap-2 md:flex">
            <Link href="/login" className="inline-flex items-center rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Sign in
            </Link>
            <Link href="/signup" className="inline-flex items-center gap-1.5 rounded-md bg-foreground px-5 py-2 text-sm font-semibold text-background transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Start free
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-md border border-border md:hidden"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
        <AnimatePresence>
          {mobileOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden border-t border-border md:hidden"
            >
              <nav className="space-y-1 px-4 py-3">
                {navLinks.map((link) => (
                  <Link
                    key={link.label}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className="block rounded-md px-3 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    {link.label}
                  </Link>
                ))}
                <div className="grid grid-cols-2 gap-2 pt-2">
                  <Link href="/login" onClick={() => setMobileOpen(false)} className="inline-flex items-center justify-center rounded-md border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    Sign in
                  </Link>
                  <Link href="/signup" onClick={() => setMobileOpen(false)} className="inline-flex items-center justify-center rounded-md bg-foreground px-4 py-2 text-sm font-semibold text-background transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    Start free
                  </Link>
                </div>
              </nav>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <main>
        {/* ── Hero ── */}
        <section className="relative mx-auto max-w-6xl overflow-visible px-4 pb-4 pt-14 sm:px-6 md:pt-24">
          {/* 2027 mesh backdrop */}
          <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
            <div className="hero-grid-fade bg-grid absolute inset-0 opacity-70" />
            <div className="aurora !relative h-[420px] opacity-90">
              <span className="a1 animate-drift" />
              <span className="a2 animate-drift-slow" />
              <span className="a3" />
            </div>
            <div className="absolute left-1/2 top-6 h-72 w-[52rem] max-w-[110vw] -translate-x-1/2 rounded-full bg-gradient-to-r from-[#1D4B37]/15 via-[#2F6B4C]/12 to-transparent blur-[90px]" />
          </div>
          <div className="mx-auto max-w-3xl text-center">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
              className="flex justify-center"
            >
              <span className="shimmer-badge glass inline-flex items-center gap-2 rounded-full px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-foreground">
                <span className="h-1.5 w-1.5 rounded-full bg-gradient-to-r from-[#1D4B37] to-[#2F6B4C]" aria-hidden />
                AI growth automation · SEO → revenue
              </span>
            </motion.div>
            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.08, ease: 'easeOut' }}
              className="font-display mt-5 text-[2.75rem] font-semibold leading-[1.04] tracking-tight text-balance sm:text-6xl md:text-[4.6rem]"
            >
              Create. Rank. Grow <em className="italic text-gradient-soft">Monetize</em>
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.16, ease: 'easeOut' }}
              className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground md:text-lg"
            >
              AI-powered growth automation that discovers your highest-value search opportunities,
              creates and optimizes content, improves Google and AI visibility, and turns organic
              traffic into measurable revenue
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.24, ease: 'easeOut' }}
              className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row"
            >
              <Link
                href="/signup"
                className="btn-brand btn-shine animate-cta-glow inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl px-8 text-[15px] font-semibold text-white hover:brightness-110 sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Start Growing
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/free-tools"
                className="glass inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl px-8 text-[15px] font-semibold text-foreground hover:bg-muted sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Explore Free SEO Tools
              </Link>
            </motion.div>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.7, delay: 0.36 }}
              className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-4"
            >
              <div className="flex flex-col items-center gap-3 sm:flex-row sm:gap-4">
                <div className="flex items-center gap-4">
                  {outcomes.map((o) => (
                    <div key={o.label} className="flex items-center gap-2">
                      <span className="text-lg font-bold text-foreground">{o.metric}</span>
                      <span className="hidden text-xs text-muted-foreground sm:inline">{o.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          </div>

          <FilingDeskMockup />
        </section>

        {/* ── Filing destinations strip ── */}
        <section className="mt-16 border-y border-border bg-card/50 md:mt-24">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
            <p className="text-center font-mono text-[11px] font-medium uppercase tracking-[0.22em] text-muted-foreground">
              Files directly to your stack
            </p>
            <div className="mt-6 flex flex-wrap items-baseline justify-center gap-x-10 gap-y-3 text-muted-foreground">
              <span className="font-display text-xl font-semibold text-foreground/80">WordPress</span>
              <span className="font-display text-xl italic text-foreground/80">Blogger</span>
              <span className="font-mono text-base font-semibold text-foreground/80">Webhooks</span>
              <span className="text-lg font-medium text-foreground/80">Custom CMS</span>
            </div>
            <p className="mt-4 text-center font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
              Opportunity → Content → Visibility → Traffic → Monetization → Revenue → Optimization
            </p>
          </div>
        </section>

        {/* ── Metrics ── */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 md:py-20">
          <motion.dl {...fadeUp} className="grid grid-cols-2 gap-8 md:grid-cols-4">
            {[
              { value: `${ALL_TOOLS.length}+`, label: 'Free research tools', note: 'No account needed' },
              { value: '9', label: 'Content languages', note: 'Filed natively, not translated' },
              { value: '10', label: 'Free credits to start', note: 'No card required' },
              { value: '5', label: 'Payment providers', note: 'Cards, PayPal, AirTM, Payeer, Polar' },
            ].map((s) => (
              <div key={s.label} className="border-t-2 border-foreground pt-4">
                <dt className="order-2 mt-1 text-sm font-medium text-muted-foreground">{s.label}</dt>
                <dd className="tnum font-display order-1 text-4xl font-semibold tracking-tight md:text-[2.6rem]">
                  {s.value}
                </dd>
                <dd className="mt-1 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">{s.note}</dd>
              </div>
            ))}
          </motion.dl>
        </section>

        {/* ── Platform ── */}
        <section id="platform" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-14 sm:px-6 md:py-20">
          <SectionHeader
            kicker="01 — The platform"
            title={<>A newsroom workflow, not a slot machine</>}
            lede="Six desks work every story before it files. You see each one — and you hold the red pen"
          />
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f, i) => (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-64px' }}
                transition={{ duration: 0.5, delay: (i % 3) * 0.07, ease: 'easeOut' }}
                className="hover-lift group relative rounded-2xl border border-border bg-card p-6 overflow-hidden"
              >
                <div aria-hidden className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#1D4B37]/50 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                <div className="icon-tile on-brand h-10 w-10">
                  <f.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-[17px] font-semibold tracking-tight">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.description}</p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* ── Method (ink panel) ── */}
        <section id="method" className="mx-auto max-w-6xl scroll-mt-24 px-4 sm:px-6">
          <motion.div
            {...fadeUp}
            className="grain relative overflow-hidden rounded-3xl border border-foreground/20 bg-foreground px-6 py-14 text-background md:px-14 md:py-20 shadow-[0_32px_80px_-32px_rgb(15_23_42/0.6)]"
          >
            <div aria-hidden className="pointer-events-none absolute inset-0">
              <div className="absolute -left-20 -top-20 h-72 w-72 rounded-full bg-[#1D4B37]/30 blur-[90px]" />
              <div className="absolute -right-20 top-10 h-72 w-72 rounded-full bg-[#2F6B4C]/25 blur-[90px]" />
              <div className="bg-grid absolute inset-0 opacity-[0.12]" />
            </div>
            <div className="relative">
            <p className="kicker flex items-center !text-background/80">
              <span className="kicker-mark" aria-hidden />
              02 — The method
            </p>
            <div className="mt-4 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
              <h2 className="font-display max-w-xl text-3xl font-semibold leading-[1.08] tracking-tight text-balance md:text-[2.75rem]">
                Three desks. One deadline: publish day
              </h2>
              <p className="max-w-sm text-[15px] leading-relaxed text-background/85">
                The same loop elite editorial teams run — compressed from two weeks into an afternoon
              </p>
            </div>
            <div className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
              {steps.map((s) => (
                <div key={s.n} className="border-t border-background/20 pt-6">
                  <div className="flex items-center justify-between">
                    <span className="font-display tnum text-5xl font-semibold text-transparent bg-clip-text bg-[#9FC4B0]">{s.n}</span>
                    <s.icon className="h-5 w-5 text-background/70" />
                  </div>
                  <h3 className="mt-4 text-lg font-semibold tracking-tight">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-background/85">{s.description}</p>
                </div>
              ))}
            </div>
            </div>
          </motion.div>
        </section>

        {/* ── Free tools index ── */}
        <section id="free-tools" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <SectionHeader
              kicker="03 — Free tools"
              title={<>The research desk is open to everyone</>}
              lede="Professional-grade SEO instruments, free forever. No account, no paywall on the basics"
            />
          </div>
          <motion.div {...fadeUp} className="mt-10 border-t border-border">
            {spotlightTools.map((tool) => (
              <Link
                key={tool.slug}
                href={tool.href}
                className="group grid grid-cols-[1fr_auto] items-center gap-4 border-b border-border py-5 transition-colors hover:bg-card sm:grid-cols-[1fr_auto_auto] sm:gap-8 sm:px-4"
              >
                <div className="min-w-0">
                  <h3 className="text-[16px] font-semibold tracking-tight group-hover:underline group-hover:underline-offset-4">
                    {tool.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                    {tool.description}
                  </p>
                </div>
                <span className="hidden rounded border border-border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-muted-foreground sm:inline">
                  {CATEGORY_LABEL[tool.category]}
                </span>
                <span className="flex h-9 w-9 items-center justify-center rounded-full border border-border transition-all group-hover:border-foreground group-hover:bg-foreground group-hover:text-background">
                  <ArrowUpRight className="h-4 w-4" />
                </span>
              </Link>
            ))}
          </motion.div>
          <motion.div {...fadeUp} className="mt-8 flex justify-center">
            <Link href="/free-tools" className="inline-flex items-center gap-2 rounded-md border border-border px-6 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Browse all {ALL_TOOLS.length} tools
              <ArrowRight className="h-4 w-4" />
            </Link>
          </motion.div>
        </section>

        {/* ── Outcomes ── */}
        <section className="border-y border-border bg-card/50">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24">
            <SectionHeader
              kicker="Proven results"
              title={<>Measurable growth, <em className="italic text-brand">not vanity metrics</em></>}
            />
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {outcomes.map((o, i) => (
                <motion.div
                  key={o.label}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-64px' }}
                  transition={{ duration: 0.5, delay: i * 0.07, ease: 'easeOut' }}
                  className="flex flex-col rounded-xl border border-border bg-card p-6"
                >
                  <span className="font-display tnum text-4xl font-bold tracking-tight text-brand">{o.metric}</span>
                  <span className="mt-2 text-sm font-semibold">{o.label}</span>
                  <span className="mt-2 text-sm leading-relaxed text-muted-foreground">{o.description}</span>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Pricing ── */}
        <section id="pricing" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16 sm:px-6 md:py-24">
          <div className="mx-auto max-w-3xl text-center">
            <div className="flex justify-center">
              <Kicker centered>Pricing</Kicker>
            </div>
            <h2 className="font-display mt-4 text-3xl font-semibold leading-[1.1] tracking-tight text-balance md:text-[2.75rem]">
              Pay for output, not seats
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">
              Start with 10 free filing credits and scale when your publishing workflow needs more capacity
            </p>
            <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
              Every account starts on the Free plan (10 credits, 1 site) — upgrade only when you need volume
            </p>
            <p className="mx-auto mt-2 max-w-xl text-xs text-muted-foreground">
              Autopilot (manual → assisted → smart → growth) is included on every plan with server-side guardrails. Publishing always needs your approval
            </p>
          </div>
          <div className="mt-12 grid items-stretch gap-4 lg:grid-cols-3">
            {plans.map((plan, i) => (
              <motion.div
                key={plan.name}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-64px' }}
                transition={{ duration: 0.5, delay: i * 0.07, ease: 'easeOut' }}
                className={`relative flex flex-col rounded-2xl p-7 ${
                  plan.featured
                    ? 'grain gradient-ring featured-tier bg-foreground text-background shadow-[0_24px_64px_-24px_rgb(15_118_110/0.55)]'
                    : 'card-premium hover-lift overflow-hidden border border-border bg-card'
                }`}
              >
                {plan.featured && (
                  <span className="shimmer-badge absolute -top-3 left-7 rounded-md bg-[#1D4B37] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-white shadow-lg">
                    Most filed
                  </span>
                )}
                <h3 className="font-mono text-xs font-semibold uppercase tracking-[0.18em] opacity-80">{plan.name}</h3>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="font-display tnum text-5xl font-semibold tracking-tight">{plan.price}</span>
                  <span className="text-sm opacity-80">{plan.period}</span>
                </div>
                <p className={`mt-2 text-sm ${plan.featured ? 'text-background/85' : 'text-muted-foreground'}`}>
                  {plan.description}
                </p>
                <ul className={`mt-6 flex-1 space-y-3 border-t pt-6 text-sm ${plan.featured ? 'border-background/15' : 'border-border'}`}>
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2.5">
                       <Check className={`mt-0.5 h-4 w-4 shrink-0 ${plan.featured ? 'text-teal-300' : 'text-brand'}`} strokeWidth={2.5} />
                      <span className={plan.featured ? 'text-background/85' : ''}>{f}</span>
                    </li>
                  ))}
                </ul>
                <Button
                  asChild
                  variant={plan.featured ? 'default' : 'outline'}
                  className={`mt-7 w-full font-semibold ${
                    plan.featured ? 'bg-brand text-white hover:bg-brand-strong' : ''
                  }`}
                >
                  <Link href="/signup">
                    {plan.cta}
                  </Link>
                </Button>
              </motion.div>
            ))}
          </div>
        </section>

        {/* ── FAQ ── */}
        <section id="faq" className="mx-auto max-w-3xl scroll-mt-24 px-4 pb-16 sm:px-6 md:pb-24">
          <div className="text-center">
            <div className="flex justify-center">
              <Kicker centered>Colophon Q&A</Kicker>
            </div>
            <h2 className="font-display mt-4 text-3xl font-semibold tracking-tight md:text-4xl">
              Asked at the front desk
            </h2>
          </div>
          <motion.div {...fadeUp} className="mt-10 border-t border-border">
            <Accordion type="single" collapsible>
              {faqs.map((faq, i) => (
                <AccordionItem key={i} value={`item-${i}`} className="border-b border-border px-1">
                  <AccordionTrigger className="py-5 text-left text-[15px] font-semibold hover:no-underline">
                    {faq.q}
                  </AccordionTrigger>
                  <AccordionContent className="pb-5 text-sm leading-relaxed text-muted-foreground">
                    {faq.a}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </motion.div>
        </section>

        {/* ── Final CTA ── */}
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 md:pb-28">
          <motion.div
            {...fadeUp}
            className="grain relative overflow-hidden rounded-3xl border border-[#1D4B37]/20 bg-[#1D4B37] px-6 py-16 text-center text-white shadow-[0_32px_80px_-28px_rgb(15_118_110/0.65)] md:py-20"
          >
            <div aria-hidden className="pointer-events-none absolute inset-0">
              <div className="absolute -left-16 -top-16 h-64 w-64 rounded-full bg-white/15 blur-[70px] animate-drift" />
              <div className="absolute -right-16 -bottom-16 h-64 w-64 rounded-full bg-cyan-300/25 blur-[70px] animate-drift-slow" />
              <div className="bg-grid absolute inset-0 opacity-[0.14]" />
            </div>
            <div className="relative">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-white/85">
              The late edition is yours
            </p>
            <h2 className="font-display mx-auto mt-4 max-w-2xl text-3xl font-semibold leading-[1.08] tracking-tight text-balance md:text-5xl">
              Your next ranking article is one brief away
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-white/80">
              10 free filing credits. No credit card. Your first draft before lunch
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/signup"
                className="btn-shine inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-white px-8 text-[15px] font-semibold text-[#123527] shadow-[0_16px_40px_-16px_rgb(0_0_0/0.45)] hover:bg-white/90 sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Claim 10 free credits
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/free-tools"
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-white/40 bg-transparent px-8 text-[15px] text-white hover:bg-white/10 hover:text-white sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Try the free tools first
              </Link>
            </div>
            </div>
          </motion.div>
        </section>
      </main>

      {/* ── Footer ── */}
      <footer className="border-t border-border">
        <div className="mx-auto max-w-6xl px-4 pb-8 pt-14 sm:px-6">
          <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
            <div>
              <BrandMark />
              <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted-foreground">
                The AI newsroom for SEO content — researched, sourced, scored, and filed while you hold the red pen
              </p>
              <p className="mt-4 flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-600" aria-hidden />
                All systems filing
              </p>
            </div>
            {[
              {
                title: 'Desk',
                links: [
                  { label: 'Platform', href: '#platform' },
                  { label: 'Method', href: '#method' },
                  { label: 'Pricing', href: '#pricing' },
                  { label: 'Sign in', href: '/login' },
                ],
              },
              {
                title: 'Research',
                links: [
                  { label: 'All free tools', href: '/free-tools' },
                  { label: 'SEO page audit', href: '/free-tools/seo-page-audit' },
                  { label: 'Keyword gaps', href: '/free-tools/keyword-gap-analyzer' },
                  { label: 'Index status', href: '/free-tools/index-status-checker' },
                  { label: 'BlogPilot vs Semrush', href: '/compare/blogpilot-vs-semrush' },
                  { label: 'BlogPilot vs Surfer', href: '/compare/blogpilot-vs-surfer' },
                ],
              },
              {
                title: 'Office',
                links: [
                  { label: 'Start free', href: '/signup' },
                  { label: 'About BlogPilot', href: '/about' },
                  { label: 'Methodology', href: '/methodology' },
                  { label: 'Support', href: 'mailto:support@blogpilot.ai' },
                  { label: 'Privacy', href: '/privacy' },
                  { label: 'Terms', href: '/terms' },
                ],
              },
            ].map((col) => (
              <div key={col.title}>
                <h4 className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  {col.title}
                </h4>
                <ul className="mt-4 space-y-2.5">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      <Link href={link.href} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="font-display mt-14 select-none text-[19vw] font-semibold leading-[0.85] tracking-tight text-foreground/[0.06] md:text-[10rem]" aria-hidden>
            BlogPilot
          </p>
          <div className="mt-6 flex flex-col items-center justify-between gap-3 border-t border-border pt-6 sm:flex-row">
            <p className="text-xs text-muted-foreground">© {copyrightYear} BlogPilot. Set in Fraunces & Inter.</p>
            <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
              Research → Draft → File
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
