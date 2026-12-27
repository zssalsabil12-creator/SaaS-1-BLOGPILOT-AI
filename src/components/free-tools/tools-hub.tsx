'use client';

import React, { useMemo, useState, useEffect } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Goal,
  Type,
  Code,
  Search,
  Link2,
  Share2,
  Bot,
  ArrowRightLeft,
  FileJson,
  Heading1,
  FileText,
  BarChart3,
  BookOpen,
  CaseSensitive,
  Link as LinkIcon,
  HelpCircle,
  FileCode,
  GitBranch,
  Braces,
  Percent,
  KeyRound,
  Gauge,
  Calculator,
  Zap,
  ArrowRight,
  ArrowUpRight,
  Check,
  Sparkles,
  Layers,
  Star,
  Lightbulb,
  ScanSearch,
  WandSparkles,
  ListTree,
  Image,
  Rocket,
  Map,
  Languages,
  Mail,
  BadgeCheck,
  SearchCheck,
  Unlink,
  Megaphone,
  Radar,
  Anchor,
  Network,
  Scale,
} from 'lucide-react';
import { ALL_TOOLS, TOOL_CATEGORIES } from '@/lib/free-tools/tool-registry';
import { getVariant, getExperimentSeed } from '@/lib/experiments';
import type { ToolCategory, ToolDefinition } from '@/lib/free-tools/types';

const iconMap: Record<string, React.ElementType> = {
  Goal,
  Type,
  Code,
  Search,
  Link2,
  Share2,
  Bot,
  ArrowRightLeft,
  FileJson,
  Heading1,
  FileText,
  BarChart3,
  BookOpen,
  CaseSensitive,
  LinkIcon,
  HelpCircle,
  FileCode,
  GitBranch,
  Braces,
  Percent,
  KeyRound,
  Gauge,
  Calculator,
  ScanSearch,
  WandSparkles,
  ListTree,
  Image,
  Rocket,
  Map,
  Languages,
  Mail,
  BadgeCheck,
  SearchCheck,
  Unlink,
  Megaphone,
  Radar,
  Anchor,
  Network,
  Scale,
};

const categoryStyles: Record<string, { dot: string; badge: string }> = {
  ai: { dot: 'bg-brand', badge: 'text-muted-foreground bg-muted' },
  seo: { dot: 'bg-brand', badge: 'text-muted-foreground bg-muted' },
  content: { dot: 'bg-slate-400', badge: 'text-muted-foreground bg-muted' },
  keywords: { dot: 'bg-slate-500', badge: 'text-muted-foreground bg-muted' },
  'internal-linking': { dot: 'bg-amber-500', badge: 'text-muted-foreground bg-muted' },
  analysis: { dot: 'bg-slate-500', badge: 'text-muted-foreground bg-muted' },
  affiliate: { dot: 'bg-blue-500', badge: 'text-blue-700 dark:text-blue-300 bg-blue-500/10' },
  'technical-seo': { dot: 'bg-slate-400', badge: 'text-muted-foreground bg-muted' },
  geo: { dot: 'bg-cyan-500', badge: 'text-cyan-700 dark:text-cyan-300 bg-cyan-500/10' },
  'structured-data': { dot: 'bg-slate-400', badge: 'text-muted-foreground bg-muted' },
  developer: { dot: 'bg-slate-500', badge: 'text-muted-foreground bg-muted' },
  text: { dot: 'bg-slate-400', badge: 'text-muted-foreground bg-muted' },
};

const fadeInUp = {
  initial: { opacity: 0, y: 20 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-60px' } as const,
  transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] as const },
};

function ToolCard({ tool, index }: { tool: ToolDefinition; index: number }) {
  const style = categoryStyles[tool.category] ?? categoryStyles.seo;
  const Icon = iconMap[tool.icon] || Search;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: index * 0.05 }}
      viewport={{ once: true }}
      className="group relative"
    >
      <Link href={tool.href} className="block h-full rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <div className="card-premium hover-lift data-[tilting=true]:border-brand/30 relative h-full overflow-hidden rounded-2xl p-6" data-tilt>
          <div className="relative">
            {/* Header */}
            <div className="mb-4 flex items-start justify-between">
              <div className="icon-tile h-12 w-12">
                <Icon className="h-5 w-5" aria-hidden />
              </div>
              <div className="flex items-center gap-2">
                {tool.isNew && (
                  <span className="rounded-full border border-brand/25 bg-brand/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-brand">
                    New
                  </span>
                )}
                {tool.benefit && (
                  <span className={`rounded-full border border-border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${style.badge}`}>
                    {tool.benefit}
                  </span>
                )}
              </div>
            </div>

            {/* Content */}
            <h3 className="text-lg font-semibold tracking-tight text-foreground">{tool.title}</h3>
            <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground">{tool.description}</p>

            {/* CTA */}
            <div className="mt-5 flex items-center gap-2 text-sm font-medium text-brand transition group-hover:gap-3">
              {tool.cta}
              <ArrowUpRight className="h-4 w-4 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
            </div>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}

function ToolsGridWithFilter() {
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [query, setQuery] = useState('');

  const filteredTools = useMemo(() => {
    let result = ALL_TOOLS;
    if (activeCategory !== 'all') {
      result = result.filter((t) => t.category === activeCategory);
    }
    if (query.trim()) {
      const q = query.toLowerCase();
      result = result.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.category.includes(q) ||
          (t.searchTerms ?? []).some((term) => term.toLowerCase().includes(q))
      );
    }
    return result;
  }, [activeCategory, query]);

  return (
    <div>
      {/* Search + Filters */}
      <div className="flex flex-col items-center gap-4">
        <div className="relative w-full max-w-lg">
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tools by name, category, or keyword..."
            aria-label="Search free SEO tools"
            className="w-full rounded-2xl border border-border bg-card py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-primary/50 focus:ring-2 focus:ring-primary/20"
          />
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {TOOL_CATEGORIES.map((cat) => (
            <button
              key={cat.key}
              onClick={() => setActiveCategory(cat.key)}
              aria-pressed={activeCategory === cat.key}
              className={`rounded-full px-4 py-2 text-sm font-medium transition-all ${
                activeCategory === cat.key
                  ? 'bg-primary/15 text-primary ring-1 ring-primary/30'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {filteredTools.map((tool, i) => (
          <ToolCard key={tool.slug} tool={tool} index={i} />
        ))}
      </div>

      {filteredTools.length === 0 && (
        <div className="mt-16 text-center">
          <Search className="mx-auto h-10 w-10 text-muted-foreground/30" />
          <p className="mt-3 text-muted-foreground">No tools match your search</p>
          <button onClick={() => { setQuery(''); setActiveCategory('all'); }} className="mt-2 text-sm text-primary hover:underline">
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
}

export function ToolsHub() {
  const featuredTool = ALL_TOOLS.find((t) => t.featured);
  const editorsPicks = ALL_TOOLS.filter((t) => t.popular).slice(0, 6);
  const newTools = ALL_TOOLS.filter((t) => t.isNew).slice(0, 6);
  const geoTools = ALL_TOOLS.filter((t) => t.category === 'geo');
  const [trending, setTrending] = useState<string[]>([]);
  // Experiment variant assigned AFTER mount: SSR always renders 'control' so
  // hydration matches; the client bucket applies post-hydration (React #418 fix).
  const [heroCtaVariant, setHeroCtaVariant] = useState<'control' | 'variant'>('control');

  useEffect(() => {
    // Deferred via rAF so the assignment happens in a scheduler callback
    // (not a synchronous effect body): SSR still renders 'control' for a
    // matching hydration, then the client bucket applies post-hydration.
    const raf = requestAnimationFrame(() => {
      try {
        setHeroCtaVariant(getVariant('hub-hero-cta', getExperimentSeed()));
      } catch { /* keep control */ }
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    const c = new AbortController();
    const run = async () => {
      try {
        const r = await fetch('/api/free-tools/trending', { signal: c.signal });
        if (!r.ok) return;
        const j = await r.json();
        const list = Array.isArray(j?.data?.trending) ? (j.data.trending as string[]) : [];
        if (list.length > 0) setTrending(list);
      } catch { /* hub works without trending */ }
    };
    void run();
    return () => c.abort();
  }, []);

  const trendingTools = trending
    .map((slug) => ALL_TOOLS.find((t) => t.slug === slug))
    .filter((t): t is (typeof ALL_TOOLS)[number] => !!t)
    .slice(0, 6);

  return (
    <div className="-mx-5 px-5 md:-mx-8 md:px-8">
      {/* ── Masthead ── */}
      <section className="masthead">
        <div className="mx-auto max-w-[1280px]">
          <div className="masthead__dateline">
            <span>BlogPilot AI</span>
            <span>The instruments</span>
          </div>
          <h1 className="masthead__title">
            Free SEO, GEO &amp; Affiliate Marketing Tools
          </h1>
          <p className="masthead__lede">
            Explore 53 free SEO, GEO, affiliate marketing, technical SEO, keyword research, and AI-search tools.
            Audit pages, find content opportunities, and inspect readiness signals — no signup required for basic use.
          </p>
          <div className="masthead__actions">
            <Link href="/free-tools/content-opportunity-analyzer" className="site-action">
              {heroCtaVariant === 'variant' ? 'Find My Content Gaps' : 'Try the Analyzer'}
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <Link href="/dashboard/generate" className="site-action site-action--ghost">
              <span className="flex flex-col items-start">
                <span>Start Article Builder</span>
                <span className="text-[10px] font-normal opacity-70">Account required</span>
              </span>
            </Link>
          </div>
          <p className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[#75736A]">
            <span className="flex items-center gap-1.5">
              <Check className="h-3 w-3 text-[#1D4B37]" aria-hidden /> No credit card
            </span>
            <span className="flex items-center gap-1.5">
              <Check className="h-3 w-3 text-[#1D4B37]" aria-hidden /> Free forever
            </span>
            <span className="flex items-center gap-1.5">
              <Check className="h-3 w-3 text-[#1D4B37]" aria-hidden /> No signup needed
            </span>
          </p>
          <div className="masthead__rule" />
        </div>
      </section>

      {/* ── Featured Tool ── */}
      {featuredTool && (
        <motion.section {...fadeInUp} className="mx-auto mt-12 max-w-5xl md:mt-16">
          <div className="card-premium relative overflow-hidden rounded-2xl p-8 md:p-12">
            <div className="relative flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
              <div className="max-w-xl">
                <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-primary/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-brand">
                  <Sparkles className="h-3 w-3" />
                  Flagship Tool
                </div>
                <h2 className="text-2xl font-bold text-foreground md:text-3xl">{featuredTool.title}</h2>
                <p className="mt-4 text-muted-foreground md:text-lg">
                  {featuredTool.description} Powered by real SERP data.
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  {['Real SERP Data', 'Content Gaps', 'AI Structure', 'Link Suggestions'].map((f) => (
                    <span key={f} className="flex items-center gap-1.5 rounded-full border border-border bg-card/50 px-3 py-1 text-xs font-medium text-muted-foreground">
                      <Check className="h-3 w-3 text-emerald-500" />
                      {f}
                    </span>
                  ))}
                </div>
              </div>
              <Button
                size="lg"
                asChild
                className="shrink-0 rounded-xl px-8 text-base font-semibold"
              >
                <Link href={featuredTool.href}>
                  Analyze Now
                  <ArrowRight className="ml-2 h-4 w-4" aria-hidden />
                </Link>
              </Button>
            </div>
          </div>
        </motion.section>
      )}

      {/* ── Trending (real runs, last 7 days) + Editor's picks + New ── */}
      {(trendingTools.length > 0 || editorsPicks.length > 0 || newTools.length > 0) && (
        <section className="mx-auto mt-12 max-w-6xl md:mt-16">
          {trendingTools.length > 0 && (
            <div className="mb-5 rounded-3xl border border-border bg-card/50 p-6">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">
                <Sparkles className="h-3.5 w-3.5" /> Trending this week
              </p>
              <ul className="mt-4 space-y-1">
                {trendingTools.map((t) => (
                  <li key={t.slug}>
                    <Link href={t.href} className="group flex items-center justify-between gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-muted">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold">{t.title}</span>
                        <span className="block truncate text-xs text-muted-foreground">{t.benefit ?? t.description}</span>
                      </span>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:text-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="grid gap-5 md:grid-cols-2">
            {editorsPicks.length > 0 && (
              <div className="rounded-3xl border border-border bg-card/50 p-6">
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">
                  <Star className="h-3.5 w-3.5" /> Editor&apos;s picks
                </p>
                <ul className="mt-4 space-y-1">
                  {editorsPicks.map((t) => (
                    <li key={t.slug}>
                      <Link href={t.href} className="group flex items-center justify-between gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-muted">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold">{t.title}</span>
                          <span className="block truncate text-xs text-muted-foreground">{t.benefit ?? t.description}</span>
                        </span>
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:text-foreground" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {newTools.length > 0 && (
              <div className="rounded-3xl border border-border bg-card/50 p-6">
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">
                  <Sparkles className="h-3.5 w-3.5" /> New tools
                </p>
                <ul className="mt-4 space-y-1">
                  {newTools.map((t) => (
                    <li key={t.slug}>
                      <Link href={t.href} className="group flex items-center justify-between gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-muted">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold">{t.title}</span>
                          <span className="block truncate text-xs text-muted-foreground">{t.benefit ?? t.description}</span>
                        </span>
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:text-foreground" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── GEO / AI Search ── */}
      {geoTools.length > 0 && (
        <section className="mx-auto mt-16 max-w-6xl md:mt-24">
          <motion.div {...fadeInUp} className="rounded-3xl border border-cyan-500/20 bg-card p-6 md:p-8">
            <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
              <div className="max-w-2xl">
                <Badge variant="secondary" className="mb-3 inline-flex items-center gap-1.5 border border-cyan-500/20 px-4 py-1.5 text-xs font-medium uppercase tracking-widest text-cyan-700 dark:text-cyan-300">
                  <Radar className="h-3 w-3" /> GEO / AI Search
                </Badge>
                <h2 className="text-3xl font-bold tracking-tight md:text-4xl">Make your content easier for AI search to understand</h2>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground md:text-base">
                  Free, public diagnostics for crawl access, entity clarity, citation readiness, content structure, and a transparent GEO score — built on the same deterministic audit engine used by BlogPilot
                </p>
              </div>
              <Link href="/free-tools/geo-audit" className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-muted">
                Start with GEO Audit <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {geoTools.map((tool, i) => <ToolCard key={tool.slug} tool={tool} index={i} />)}
            </div>
          </motion.div>
        </section>
      )}

      {/* ── Topic Hubs ── */}
      <section className="mx-auto mt-16 max-w-6xl md:mt-24">
        <motion.div {...fadeInUp}>
          <Badge
            variant="secondary"
            className="mb-4 inline-flex items-center gap-1.5 border border-border px-4 py-1.5 text-xs font-medium uppercase tracking-widest text-brand"
          >
            <Layers className="h-3 w-3" />
            Browse by topic
          </Badge>
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
            Start with the <span className="text-brand">right SEO workflow</span>
          </h2>
          <p className="mt-4 max-w-2xl text-muted-foreground">
            Topic-specific hubs group the tools, methods, and workflows behind each search problem so you can move from research to action without guessing where to start
          </p>
        </motion.div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { href: '/free-tools/seo-tools', title: 'Free SEO Tools', desc: 'Run website SEO audits, check on-page elements, and find practical optimization opportunities.' },
            { href: '/free-tools/geo-tools', title: 'Free GEO & AI Search Tools', desc: 'Check AI crawler access, citation readiness, entities, and answer structure — without promising citations.' },
            { href: '/free-tools/technical-seo-tools', title: 'Technical SEO Tools', desc: 'Inspect crawlability, indexability, page speed, redirects, HTTP headers, and sitemaps.' },
            { href: '/free-tools/keyword-research-tools', title: 'Keyword Research Tools', desc: 'Explore competitor keyword gaps and organize topics around search intent.' },
            { href: '/free-tools/ai-seo-tools', title: 'Free AI SEO Tools', desc: 'Review content, summarize material, analyze entities, and improve editorial workflows.' },
            { href: '/free-tools/content-seo-tools', title: 'Content SEO Tools', desc: 'Improve headings, readability, internal links, snippets, and article structure.' },
          ].map((hub) => (
            <Link key={hub.href} href={hub.href} className="group rounded-2xl border border-border bg-card/50 p-5 transition hover:-translate-y-0.5 hover:border-foreground/20 hover:bg-card">
              <h3 className="font-semibold tracking-tight group-hover:text-brand">{hub.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{hub.desc}</p>
              <span className="mt-4 inline-flex text-sm font-semibold text-primary">Explore topic →</span>
            </Link>
          ))}
        </div>
      </section>

      {/* ── All Tools ── */}
      <section className="mx-auto mt-16 max-w-6xl md:mt-24">
        <motion.div className="mx-auto max-w-2xl text-center" {...fadeInUp}>
          <Badge
            variant="secondary"
            className="mb-4 inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium uppercase tracking-widest text-brand"
          >
            <Layers className="h-3 w-3" />
            All Tools
          </Badge>
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
            Everything you need to <span className="text-brand">research content</span>
          </h2>
          <p className="mt-4 text-muted-foreground">
            From keyword research to internal linking, each tool is built for real SEO workflows
          </p>
        </motion.div>

        <div className="mt-10">
          <ToolsGridWithFilter />
        </div>
      </section>

      {/* ── How It Works ── */}
      <section className="mx-auto mt-20 max-w-5xl md:mt-28">
        <motion.div className="mx-auto max-w-2xl text-center" {...fadeInUp}>
          <Badge
            variant="secondary"
            className="mb-4 inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium uppercase tracking-widest text-brand"
          >
            How It Works
          </Badge>
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
            Three simple <span className="text-brand">steps</span>
          </h2>
        </motion.div>

        <motion.div
          className="mt-14 grid gap-8 md:grid-cols-3 md:gap-10"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-40px' }}
        >
          {[
            { step: '01', icon: Search, title: 'Enter a keyword or URL', description: 'Paste a target keyword, article URL, or website to start the analysis' },
            { step: '02', icon: BarChart3, title: 'Analyze top results', description: 'We fetch real ranking pages and extract headings, word counts, FAQs, and content gaps' },
            { step: '03', icon: FileText, title: 'Improve and verify the page', description: 'Apply the relevant fixes, strengthen the content, and rerun the checks before publishing' },
          ].map((item) => (
            <motion.div
              key={item.step}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              viewport={{ once: true }}
              className="text-center"
            >
              <div className="relative mx-auto mb-6 flex h-20 w-20 items-center justify-center">
                <div className="relative flex h-20 w-20 items-center justify-center rounded-2xl border border-border bg-card">
                  <item.icon className="h-8 w-8 text-brand" />
                  <span className="absolute -right-2.5 -top-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-foreground text-xs font-bold text-background">
                    {item.step}
                  </span>
                </div>
              </div>
              <h3 className="text-lg font-semibold text-foreground">{item.title}</h3>
              <p className="mx-auto mt-2.5 max-w-xs text-sm leading-relaxed text-muted-foreground">
                {item.description}
              </p>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* ── Why These Tools ── */}
      <section className="mx-auto mt-20 max-w-5xl md:mt-28">
        <motion.div className="mx-auto max-w-2xl text-center" {...fadeInUp}>
          <Badge
            variant="secondary"
            className="mb-4 inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium uppercase tracking-widest text-brand"
          >
            Why BlogPilot
          </Badge>
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
            Not just another <span className="text-brand">free tool page</span>
          </h2>
          <p className="mt-4 text-muted-foreground">
            Each tool focuses on a defined task. Review the findings, follow the evidence, and use related tools when a deeper check is needed.
          </p>
        </motion.div>

        <motion.div
          className="mt-12 grid gap-4 sm:grid-cols-2 md:grid-cols-3"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-40px' }}
        >
          {[
            { icon: Search, title: 'Real SERP Data', desc: 'Results from actual search rankings, not random data.' },
            { icon: Goal, title: 'Actionable Output', desc: 'Scores that explain why and what to improve.' },
            { icon: Link2, title: 'Connected Topic Clusters', desc: 'Move between related tools and guides through contextual internal links.' },
            { icon: Sparkles, title: 'Evidence-Aware Guidance', desc: 'Separate observed page signals from recommendations and assumptions.' },
            { icon: Check, title: 'Free Basic Use', desc: 'Run the public tools without creating an account.' },
            { icon: ArrowRight, title: 'Clear Next Steps', desc: 'Use each result to decide what to fix or investigate next.' },
          ].map((item, i) => (
            <motion.div
              key={item.title}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: i * 0.05 }}
              viewport={{ once: true }}
              className="flex gap-4 rounded-2xl border border-border bg-card/50 p-5"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                <item.icon className="h-5 w-5 text-brand" />
              </div>
              <div>
                <h3 className="font-semibold text-foreground">{item.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{item.desc}</p>
              </div>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* ── CTA ── */}
      <motion.section {...fadeInUp} className="mx-auto mt-20 max-w-4xl md:mt-28">
        <div className="relative overflow-hidden rounded-2xl border border-border bg-card px-6 py-16 text-center md:py-20">
          <div className="relative mx-auto max-w-xl">
            <div className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-4 py-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <Check className="h-3.5 w-3.5" />
              Free forever — no account required
            </div>
            <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
              Ready to build better content?
            </h2>
            <p className="mx-auto mt-4 max-w-lg text-muted-foreground md:text-lg">
              Start with a free checker, understand what the result shows, and decide which content or technical improvement to make next
            </p>
            <p className="mx-auto mt-2 max-w-lg font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
              Free tool → opportunities → account → connect site → execute on autopilot
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button
                size="lg"
                asChild
                className="w-full rounded-xl px-8 text-base font-semibold sm:w-auto"
              >
                <Link href="/free-tools/content-opportunity-analyzer">
                  Open the Analyzer
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
              <Button
                variant="ghost"
                size="lg"
                asChild
                className="w-full rounded-full text-muted-foreground hover:text-foreground sm:w-auto"
              >
                <Link href="/signup">Create a free account</Link>
              </Button>
            </div>
            <p className="mx-auto mt-6 max-w-lg text-xs text-muted-foreground">
              Compare options:{' '}
              <Link href="/compare/blogpilot-vs-semrush" className="underline hover:text-foreground">vs Semrush</Link>
              {' · '}
              <Link href="/compare/blogpilot-vs-surfer" className="underline hover:text-foreground">vs Surfer</Link>
              {' · '}
              <Link href="/compare/blogpilot-vs-frase" className="underline hover:text-foreground">vs Frase</Link>
            </p>
          </div>
        </div>
      </motion.section>

      {/* Bottom spacer */}
      <div className="h-12" />
    </div>
  );
}
