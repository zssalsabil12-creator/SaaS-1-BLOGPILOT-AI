'use client';

/**
 * THE SURVEY — BlogPilot's landing.
 *
 * One continuous scroll-driven journey over a single WebGL world: a terraced
 * survey plate on a sheet of graph paper, with a copper vein that is
 * *plotted* as the reader travels. The DOM is printed on that table — white
 * sheets for the chapters that carry evidence, open paper for the chapters
 * that let the world breathe.
 *
 * The scroll ORDER is the product's own loop:
 *   findings → disciplines → the loop → outcomes → the command desk →
 *   free tools → pricing → launch.
 *
 * Correctness contract (the project's hard rules):
 * - Nothing is ever hidden waiting on an animation. Entrance reveals arm
 *   only on elements measured below the fold, so the first paint is the
 *   final state.
 * - Reduced motion renders the static world, native scrolling, and no
 *   entrance animations at all.
 * - Scroll feeds the scene through MotionValues, never React state.
 */

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';\nimport { CookieSettingsTrigger } from '@/components/cookie-settings-trigger';
import {
  motion,
  MotionConfig,
  useInView,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import type { MotionValue } from 'framer-motion';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  FileText,
  Plus,
  Search,
  Sparkles,
  Wrench,
} from 'lucide-react';

import { useHydrationSafeReducedMotion } from '@/hooks/use-hydration-safe-reduced-motion';
import { useCurrentYear } from '@/hooks/use-hydration-safe-time';
import { useSmoothScroll, SmoothScrollProvider } from '../artistic/smooth-scroll-provider';
import { WorldCanvas } from './world-canvas';
import { WorldCursor } from './world-cursor';
import styles from './landing-world.module.css';

/* ══════════════════════════════════════════════════════════════════════════
   ink — one voice, on paper and on sheet alike
   ══════════════════════════════════════════════════════════════════════════ */

const INK = '#14171A';
const INK_SOFT = '#43443D';
const INK_MUTED = '#75736A';
const HAIRLINE = 'rgba(20,23,26,0.16)';
const HAIRLINE_SOFT = 'rgba(20,23,26,0.09)';
const PINE = '#1D4B37';
const PINE_LIT = '#2F6B4C';
const COPPER = '#8F5620';
const COPPER_LIT = '#B9641F';

type RevealTag = 'div' | 'li' | 'article' | 'section';

/* ------------------------------------------------------------------ *
 * useIsCompact — a media query that is safe to branch markup on.
 * The server renders the desktop arrangement; after hydration the
 * compact arrangement takes over. The content is identical, only
 * the layout changes.
 * ------------------------------------------------------------------ */

const COMPACT_QUERY = '(max-width: 900px)';

function useIsCompact(): boolean {
  const subscribe = (onChange: () => void) => {
    const mql = window.matchMedia(COMPACT_QUERY);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  };
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(COMPACT_QUERY).matches,
    () => false,
  );
}

/* ------------------------------------------------------------------ *
 * Reveal — the project's hydration-safe entrance.
 * The element renders in its FINAL visible state. Only an element
 * measured below the fold is hidden and then revealed via the Web
 * Animations API. If the element is already on screen, or the visitor
 * prefers reduced motion, nothing is ever hidden.
 * ------------------------------------------------------------------ */

function useArmedReveal(
  ref: React.RefObject<HTMLElement | null>,
  { from, duration = 760, delay = 0 }: { from: Keyframe; duration?: number; delay?: number },
) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const reduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    if (el.getBoundingClientRect().top < window.innerHeight * 0.94) return;

    el.style.setProperty('will-change', 'transform, opacity');
    for (const [prop, value] of Object.entries(from)) {
      el.style.setProperty(prop, String(value));
    }

    let revealed = false;
    const reveal = () => {
      if (revealed) return;
      revealed = true;
      observer.disconnect();
      window.clearTimeout(failsafe);
      el.style.removeProperty('will-change');
      el.animate([from as Keyframe, { transform: 'none', opacity: '1' }], {
        duration,
        delay,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
        fill: 'forwards',
      });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          reveal();
        }
      },
      { rootMargin: '0px 0px -6% 0px' },
    );
    observer.observe(el);

    /* Failsafe: content is never left hidden. If the observer has not
       fired — a busy main thread, an odd scroll container, an old engine —
       the element is shown anyway. */
    const failsafe = window.setTimeout(reveal, 2200);

    return () => {
      observer.disconnect();
      window.clearTimeout(failsafe);
      el.style.removeProperty('will-change');
      for (const prop of Object.keys(from)) el.style.removeProperty(prop);
    };
  }, [ref, from, duration, delay]);
}

function Reveal({
  children,
  delay = 0,
  y = 24,
  className,
  as = 'div',
}: {
  children: React.ReactNode;
  delay?: number;
  y?: number;
  className?: string;
  as?: RevealTag;
}) {
  const Component =
    as === 'li'
      ? motion.li
      : as === 'article'
        ? motion.article
        : as === 'section'
          ? motion.section
          : motion.div;
  const ref = useRef<HTMLElement>(null);

  const from = useMemo(() => ({ opacity: 0, transform: `translateY(${y}px)` }), [y]);
  useArmedReveal(ref, { from, delay });

  return (
    <Component ref={ref as never} className={className}>
      {children}
    </Component>
  );
}

/* ------------------------------------------------------------------ *
 * Count-up figures — only the numbers that are real.
 * ------------------------------------------------------------------ */

function useCountUp(target: number, start: boolean, duration = 1500) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!start) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      setValue(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, start, duration]);
  return value;
}

function Figure({ value, label, start }: { value: string; label: string; start: boolean }) {
  const numeric = parseInt(value.replace(/[^0-9]/g, ''), 10);
  const grouped = value.includes(',');
  const animated = useCountUp(Number.isNaN(numeric) ? 0 : numeric, start);
  const shown = Number.isNaN(numeric)
    ? value
    : grouped
      ? animated.toLocaleString('en-US')
      : String(animated);

  return (
    <div className="border-t pt-4" style={{ borderColor: HAIRLINE }}>
      <p className={`${styles.figure} text-[clamp(1.7rem,2.6vw,2.3rem)]`} style={{ color: INK }}>
        {shown}
      </p>
      <p className={`${styles.label} mt-2.5`} style={{ color: INK_MUTED }}>
        {label}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Kinetic type — the hero's words rise out of their own mask.
 * Pure CSS, so it is not a hydration concern and it costs no JS.
 * ------------------------------------------------------------------ */

type Segment = { text: string; accent?: string };

function KineticLine({
  segments,
  className,
  delay = 0,
}: {
  segments: Segment[];
  className?: string;
  delay?: number;
}) {
  const words: { word: string; accent?: string }[] = [];
  for (const seg of segments) {
    for (const word of seg.text.split(' ')) {
      words.push({ word, accent: seg.accent });
    }
  }

  return (
    <span className={className}>
      {words.map((entry, i) => (
        <span
          key={`${entry.word}-${i}`}
          className={styles.revealWord}
          style={{ animationDelay: `${delay + i * 85}ms` }}
        >
          <span
            className={styles.revealInner}
            style={entry.accent ? { color: entry.accent } : undefined}
          >
            {entry.word}
          </span>
          <span>&nbsp;</span>
        </span>
      ))}
    </span>
  );
}

/* ------------------------------------------------------------------ *
 * Tilt — a card that leans toward the pointer.
 * ------------------------------------------------------------------ */

function Tilt({
  children,
  className,
  strength = 6,
}: {
  children: React.ReactNode;
  className?: string;
  strength?: number;
}) {
  const reduced = useHydrationSafeReducedMotion();
  const rotateX = useMotionValue(0);
  const rotateY = useMotionValue(0);
  const sx = useSpring(rotateX, { stiffness: 170, damping: 19 });
  const sy = useSpring(rotateY, { stiffness: 170, damping: 19 });

  return (
    <motion.div
      className={className}
      style={{ rotateX: sx, rotateY: sy, transformPerspective: 900 }}
      onPointerMove={(event) => {
        if (reduced) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const px = (event.clientX - rect.left) / rect.width - 0.5;
        const py = (event.clientY - rect.top) / rect.height - 0.5;
        rotateY.set(px * strength * 2);
        rotateX.set(-py * strength * 2);
      }}
      onPointerLeave={() => {
        rotateX.set(0);
        rotateY.set(0);
      }}
    >
      {children}
    </motion.div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   the loop — chapter rail and section spy
   ══════════════════════════════════════════════════════════════════════════ */

const RAIL = [
  { num: '01', label: 'Survey', href: '#hero' },
  { num: '02', label: 'Findings', href: '#opportunity' },
  { num: '03', label: 'Disciplines', href: '#capabilities' },
  { num: '04', label: 'The loop', href: '#workflow' },
  { num: '05', label: 'Outcomes', href: '#growth-outcomes' },
  { num: '06', label: 'Command desk', href: '#dashboard' },
  { num: '07', label: 'Pricing', href: '#pricing' },
];

type SpyEntry = { id: string; chapter: number };

/** Every major section maps to a rail chapter. */
const SPY: SpyEntry[] = [
  { id: 'hero', chapter: 0 },
  { id: 'opportunity', chapter: 1 },
  { id: 'capabilities', chapter: 2 },
  { id: 'workflow', chapter: 3 },
  { id: 'why-one', chapter: 3 },
  { id: 'growth-outcomes', chapter: 4 },
  { id: 'dashboard', chapter: 5 },
  { id: 'free-tools', chapter: 5 },
  { id: 'pricing', chapter: 6 },
  { id: 'faq', chapter: 6 },
  { id: 'cta', chapter: 6 },
];

/**
 * IntersectionObserver-driven section spy: whichever tracked section sits
 * closest to the viewport's centre band is the active chapter.
 * Initial state is deterministic (chapter 0), so SSR and hydration agree.
 */
function useSectionSpy(): number {
  const [chapter, setChapter] = useState(0);

  useEffect(() => {
    const els = SPY.map((s) => document.getElementById(s.id)).filter(
      (el): el is HTMLElement => Boolean(el),
    );
    if (!els.length) return;

    const io = new IntersectionObserver(
      (entries) => {
        const mid = window.innerHeight / 2;
        let best: SpyEntry | null = null;
        let bestDist = Infinity;
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const rect = entry.boundingClientRect;
          const dist = Math.abs(rect.top + rect.height / 2 - mid);
          if (dist >= bestDist) continue;
          const found = SPY.find((s) => s.id === (entry.target as HTMLElement).id);
          if (found) {
            bestDist = dist;
            best = found;
          }
        }
        if (best) setChapter(best.chapter);
      },
      { rootMargin: '-38% 0px -38% 0px' },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  return chapter;
}

/* ══════════════════════════════════════════════════════════════════════════
   the record — product copy and data
   ══════════════════════════════════════════════════════════════════════════ */

const TRUST_FIGURES = [
  { value: '49', label: 'free SEO & GEO tools' },
  { value: '9', label: 'article languages' },
  { value: '2,000', label: 'AI credits on Agency' },
  { value: '10', label: 'steps in the growth loop' },
];

const TRUST_WORDS = [
  'SEO research',
  'keyword gaps',
  'content briefs',
  'internal links',
  'schema markup',
  'GEO readiness',
  'AI citations',
  'entities',
  'decay detection',
  'performance review',
  'autopilot publishing',
  'revenue tracking',
];

const OPPORTUNITIES = [
  {
    number: '01',
    title: 'Refresh “best affiliate SEO tools”',
    detail: 'High intent · 4 gaps · 12 min',
    category: 'Search intent',
    score: 82,
  },
  {
    number: '02',
    title: 'Add sources to comparison page',
    detail: 'AI visibility · 3 citation gaps · 8 min',
    category: 'Evidence review',
    score: 61,
  },
  {
    number: '03',
    title: 'Repair orphan cluster “SEO audit”',
    detail: 'Linking · 17 pages · 15 min',
    category: 'Internal links',
    score: 74,
  },
];

const PILLARS = [
  {
    phase: 'SEO research',
    index: 'I',
    icon: Search,
    title: 'Find what search is actually asking',
    description: 'Search demand, SERP patterns, competitor gaps and your own Search Console data — 49 free instruments included, ranked by impact before a draft is written',
  },
  {
    phase: 'Content engine',
    index: 'II',
    icon: FileText,
    title: 'Briefs that become ready-to-publish drafts',
    description: 'Structure, entities, sources and internal links are planned first; AI writing follows the brief, not a blank prompt',
  },
  {
    phase: 'Technical SEO',
    index: 'III',
    icon: Wrench,
    title: 'Technical health, fixed in order',
    description: 'Page audits, schema markup, meta tags, internal linking and page speed are checked before publish — not after',
  },
  {
    phase: 'AI search & GEO',
    index: 'IV',
    icon: Sparkles,
    title: 'Cited inside AI answers',
    description: 'Generative Engine Optimization: content gets cited inside AI Overviews, ChatGPT, Perplexity and Gemini. BlogPilot scores AI-citation readiness, adds sources and entities, and tracks when AI engines start citing your pages',
  },
];

const OUTCOMES = [
  {
    kicker: 'Organic traffic',
    title: 'Pages built to win search — and AI answers',
    body: 'Keyword research, on-page SEO and GEO readiness work together so articles can earn organic traffic from Google and get cited inside AI answers from ChatGPT, Perplexity and Gemini',
    href: '/guides/generative-engine-optimization-guide',
    cta: 'Read the GEO guide',
  },
  {
    kicker: 'Affiliate links',
    title: 'Insert your affiliate links while you draft',
    body: 'BlogPilot is made for affiliate publishers and niche sites: embed your affiliate links inside AI-drafted content, then track which pages turn organic traffic into affiliate revenue',
    href: '/features',
    cta: 'See revenue features',
  },
  {
    kicker: 'Start free',
    title: 'Free SEO tools. Free plan. No credit card',
    body: 'Run 49 free SEO tools without an account — page audit, keyword gap, GEO audit, page speed and more. The Free plan includes 10 AI credits and one site so you can start growing today',
    href: '/free-tools',
    cta: 'Explore free tools',
  },
];

const WORKFLOW = [
  {
    number: '01',
    phase: 'Research',
    title: 'Find the opportunity',
    description: 'Demand, competitor gaps, technical issues and AI-visibility signals arrive as one prioritized queue',
    note: 'The queue is ranked by impact, confidence and effort — so the first row is always the right row',
  },
  {
    number: '02',
    phase: 'Prepare',
    title: 'Build the page',
    description: 'Research becomes a brief; the brief becomes a reviewable draft with sources and links',
    note: 'Structure, entities and internal links are planned before a word is written',
  },
  {
    number: '03',
    phase: 'Review & publish',
    title: 'Ship with confidence',
    description: 'SEO checks, previews and human approval come before anything goes live',
    note: 'Meta tags, schema and images applied on the way out. The final call stays human',
  },
  {
    number: '04',
    phase: 'Measure',
    title: 'Learn from results',
    description: 'Rankings, traffic, decay and revenue decide what gets refreshed next',
    note: 'Every cycle makes the next recommendation sharper for this site, and only this site',
  },
];

const PATCHWORK = [
  'Keyword research in one tab',
  'AI drafts in another',
  'Optimization scores somewhere else',
  'Publishing through a separate plugin',
  'Revenue tracked in a spreadsheet',
];

const UNIFIED = [
  'Demand, gaps and evidence in one queue',
  'Briefs and AI drafts built from that evidence',
  'SEO and GEO checks before publish, not after',
  'Affiliate links embedded while you draft',
  'Autopilot publishing straight to WordPress',
  'Organic traffic, rankings, decay and revenue tracked together',
];

const PREVIEW_BARS = [
  { label: 'Refresh "best SEO tools"', percent: 78 },
  { label: 'Add sources to comparison', percent: 64 },
  { label: 'Repair orphan cluster', percent: 88 },
  { label: 'New brief: GEO audit', percent: 52 },
  { label: 'Update pricing page', percent: 71 },
];

const FAQS = [
  {
    q: 'How is BlogPilot different from SEO tools like Surfer or Frase?',
    a: 'Brief-and-score tools stop at the draft. BlogPilot runs the whole loop: keyword and competitor research, briefs, AI writing, on-page SEO, GEO and AI-citation checks, autopilot WordPress publishing, decay detection and revenue tracking — and each step learns from your own Search Console and revenue data.',
  },
  {
    q: 'Will the articles actually rank on Google?',
    a: 'Every draft starts from live SERP demand: the competing pages, entities, questions and gaps for your exact keyword, plus your own site data from Google Search Console. Human approval comes before publishing, and decay detection flags when a ranking page needs a refresh.',
  },
  {
    q: 'Can BlogPilot publish to WordPress automatically?',
    a: 'Yes. Connect a WordPress site and Pro or Agency plans can publish automatically — with meta tags, schema, internal links and optimized images applied. Every plan keeps pre-flight checks and human approval before anything goes live.',
  },
  {
    q: 'What is GEO, and why does it matter?',
    a: 'GEO (Generative Engine Optimization) is how your content gets cited inside AI answers — Google AI Overviews, ChatGPT, Perplexity and Gemini. BlogPilot scores AI-citation readiness, adds sources and entities, and tracks when AI engines start citing your pages.',
  },
  {
    q: 'Is there a really free plan?',
    a: 'Yes. The Free plan includes 10 AI credits and one connected site — and the full library of 49 SEO and GEO tools is free to use without an account. Start free with no credit card, and upgrade only when you need more volume or autopilot publishing.',
  },
  {
    q: 'Do I need an SEO team to use BlogPilot?',
    a: 'No. Opportunities arrive as a prioritized queue with impact, confidence and effort attached, so a solo publisher can act on them directly. Teams use the same evidence to review, approve and delegate — the final call always stays human.',
  },
  {
    q: 'Can I add my affiliate links to the articles?',
    a: 'Yes. BlogPilot is built for affiliate publishers and niche sites: insert your affiliate links inside AI-drafted content, track which pages drive organic traffic and affiliate revenue, and refresh pages before rankings decay.',
  },
  {
    q: 'How does BlogPilot help me grow organic traffic?',
    a: 'Keyword research finds real search demand, AI writing turns that demand into SEO-ready articles, GEO checks prepare pages for AI answers, and rank tracking plus decay detection show what to refresh — one workflow aimed at compounding organic traffic.',
  },
];

const FAQ_JSONLD = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQS.map((item) => ({
    '@type': 'Question',
    name: item.q,
    acceptedAnswer: { '@type': 'Answer', text: item.a },
  })),
};

const FOOTER_GROUPS = [
  {
    title: 'Product',
    links: [
      { label: 'Platform', href: '/features' },
      { label: 'Pricing', href: '/#pricing' },
      { label: 'Free tools', href: '/free-tools' },
      { label: 'Start free', href: '/signup' },
    ],
  },
  {
    title: 'Learn',
    links: [
      { label: 'Guides', href: '/guides' },
      { label: 'Comparisons', href: '/compare' },
      { label: 'Methodology', href: '/methodology' },
      { label: 'FAQ', href: '/faq' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About', href: '/about' },
      { label: 'Contact', href: '/contact' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Terms of service', href: '/terms' },
      { label: 'Privacy policy', href: '/privacy' },
      { label: 'Cookie policy', href: '/cookies' },\n      { label: 'Refund policy', href: '/refund-policy' },
    ],
  },
];

type Plan = {
  id: string;
  name: string;
  priceMonthly: number;
  description: string;
  maxSites: number | null;
  creditsPerMonth: number;
  autoPublish: boolean;
};

type Tool = { slug: string; title: string; description: string; href: string };

/* ══════════════════════════════════════════════════════════════════════════
   01 — the survey itself
   ══════════════════════════════════════════════════════════════════════════ */

function HeroSection() {
  return (
    <section
      data-station
      id="hero"
      className="relative flex min-h-[100svh] flex-col justify-between px-5 pb-9 pt-[92px] sm:px-8 lg:px-12"
    >
      <div className={styles.heroScrim} aria-hidden />

      <div className="relative w-full max-w-[56rem]">
        {/* the dateline — a publication's masthead line */}
        <div
          className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b pb-3"
          style={{ borderColor: HAIRLINE }}
        >
          <span className={`${styles.label}`} style={{ color: INK_MUTED }}>
            BlogPilot AI · Field Survey
          </span>
          <span className={`${styles.label}`} style={{ color: INK_MUTED }}>
            Organic growth &amp; revenue
          </span>
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-2">
          <span className={styles.chip} style={{ color: COPPER, borderColor: 'rgba(143,86,32,0.32)' }}>
            <span
              aria-hidden
              className="inline-block size-1.5 rounded-full"
              style={{ background: COPPER }}
            />
            $ revenue
          </span>
          <span className={styles.chip} style={{ color: PINE, borderColor: 'rgba(29,75,55,0.28)' }}>
            <span
              aria-hidden
              className="inline-block size-1.5 rounded-full"
              style={{ background: PINE }}
            />
            SEO search
          </span>
          <span className={styles.chip} style={{ color: INK_SOFT }}>
            <span
              aria-hidden
              className="inline-block size-1.5 rounded-full"
              style={{ background: INK_MUTED }}
            />
            GEO AI answers
          </span>
        </div>

        <h1 className="mt-7 max-w-[15ch] font-serif text-[clamp(2.9rem,7.6vw,6.6rem)] font-normal leading-[0.96] tracking-[-0.032em]">
          <KineticLine
            className="block"
            segments={[{ text: 'Content that ranks' }]}
            delay={120}
          />
          <KineticLine
            className="block"
            segments={[{ text: 'Then it' }, { text: 'earns', accent: COPPER }]}
            delay={330}
          />
        </h1>

        <p
          className="mt-7 max-w-[53ch] text-[16.5px] leading-[1.68]"
          style={{ color: INK_SOFT }}
        >
          BlogPilot weighs the signals your site already sends — search demand, competitor
          gaps, AI citations, your Search Console and affiliate revenue — then tells you what
          to publish first, and why it should pay
        </p>

        <p
          className="mt-8 inline-flex flex-wrap items-center gap-x-3 gap-y-2 border-y py-3 font-mono text-[11px] font-semibold uppercase tracking-[0.16em]"
          style={{ borderColor: HAIRLINE }}
        >
          <span style={{ color: PINE }}>Research</span>
          <span style={{ color: INK_MUTED }} aria-hidden>
            →
          </span>
          <span style={{ color: PINE }}>Optimize</span>
          <span style={{ color: INK_MUTED }} aria-hidden>
            →
          </span>
          <span style={{ color: INK_SOFT }}>Publish</span>
          <span style={{ color: INK_MUTED }} aria-hidden>
            →
          </span>
          <span style={{ color: COPPER }}>Grow</span>
          <span className="font-normal normal-case tracking-[0.08em]" style={{ color: INK_MUTED }}>
            — from idea to impact
          </span>
        </p>

        <div className="mt-9 flex flex-wrap items-center gap-3">
          <Link href="/signup" className={styles.ctaPrimary} data-magnetic>
            Start free
            <ArrowUpRight className="size-4" aria-hidden />
          </Link>
          <Link href="/free-tools" className={styles.ctaGhost} data-magnetic>
            49 free tools
          </Link>
        </div>

        <p className={`${styles.label} mt-5`} style={{ color: INK_MUTED }}>
          No credit card · 10 AI credits · 1 site
        </p>
      </div>

      {/* the instrument strip — the hero's right-hand margin */}
      <div className="relative mt-14 hidden w-full items-end justify-between gap-8 lg:flex">
        <p className={`${styles.scrollCue}`}>
          Scroll — the survey plots itself
          <ChevronDown className={`${styles.scrollChevron} size-4`} aria-hidden />
        </p>

        <dl className="grid grid-cols-3 gap-8 text-right">
          {[
            { k: 'Tools', v: '49' },
            { k: 'Languages', v: '9' },
            { k: 'Credits / mo', v: '2,000' },
          ].map((s) => (
            <div key={s.k}>
              <dt className={`${styles.label}`} style={{ color: INK_MUTED }}>
                {s.k}
              </dt>
              <dd className={`${styles.figure} mt-2 text-[1.6rem]`} style={{ color: INK }}>
                {s.v}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <p className={`${styles.scrollCue} mt-10 lg:hidden`}>
        Scroll — the survey plots itself
        <ChevronDown className={`${styles.scrollChevron} size-4`} aria-hidden />
      </p>
    </section>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   the record strip
   ══════════════════════════════════════════════════════════════════════════ */

function RecordBand({ toolCount }: { toolCount: number }) {
  const reduced = useHydrationSafeReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { amount: 0.3 });

  return (
    <section ref={ref} className={`${styles.scrimFull} px-5 pb-6 sm:px-8 lg:px-12`}>
      <div className="mx-auto max-w-[1280px]">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST_FIGURES.map((f, i) => (
            <Reveal key={f.label} delay={i * 0.05}>
              <Figure value={f.value} label={f.label} start={reduced ? true : inView} />
            </Reveal>
          ))}
        </div>

        <Reveal delay={0.1}>
          <p className="mt-9 max-w-[64ch] text-[15.5px] leading-[1.75]" style={{ color: INK_SOFT }}>
            {toolCount} instruments, no account required — plus a Free plan with 10 AI credits and
            one connected site, so the loop can start today without a card.
          </p>
        </Reveal>

        <div
          className={`${styles.marqueeWrap} mt-9 border-t pt-5`}
          style={{ borderColor: HAIRLINE }}
        >
          <div
            className={`${styles.marquee} whitespace-nowrap font-mono text-[11.5px] uppercase tracking-[0.14em]`}
            style={{ color: INK_MUTED }}
          >
            {[...TRUST_WORDS, ...TRUST_WORDS].map((w, i) => (
              <span key={`${w}-${i}`} className="inline-flex items-center gap-7 pr-7">
                {w}
                <span className="size-1 rounded-full" style={{ background: 'rgba(20,23,26,0.28)' }} aria-hidden />
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   02 — findings
   ══════════════════════════════════════════════════════════════════════════ */

function FindingRow({
  row,
  index,
  progress,
  reduced,
}: {
  row: (typeof OPPORTUNITIES)[number];
  index: number;
  progress: MotionValue<number>;
  reduced: boolean;
}) {
  const start = 0.08 + index * 0.14;
  const railWidth = useTransform(progress, [start, start + 0.3], ['0%', `${row.score}%`]);

  return (
    <li
      className="flex flex-col gap-2 border-b py-6 last:border-b-0 sm:flex-row sm:items-baseline sm:gap-6 sm:py-7"
      style={{ borderColor: HAIRLINE }}
    >
      <p className={`${styles.figure} text-[12px] font-semibold tracking-[0.08em]`} style={{ color: COPPER }}>
        {row.number}
      </p>
      <div className="min-w-0 flex-1">
        <h3
          className="font-display text-[clamp(1.15rem,1.9vw,1.45rem)] font-semibold leading-[1.2] tracking-[-0.018em] text-balance"
          style={{ color: INK }}
        >
          {row.title}
        </h3>
        <p className={`${styles.label} mt-2`} style={{ color: INK_MUTED }}>
          {row.detail}
        </p>
        <div className="mt-4 h-[3px] w-full max-w-[320px] overflow-hidden" style={{ background: 'rgba(20,23,26,0.08)' }}>
          <motion.div
            className="h-full"
            style={{ width: reduced ? `${row.score}%` : railWidth, background: PINE }}
          />
        </div>
      </div>
      <span className={`${styles.label} sm:text-right`} style={{ color: INK_MUTED }}>
        {row.category}
      </span>
    </li>
  );
}

function FindingsSection() {
  const listRef = useRef<HTMLOListElement>(null);
  const { scrollYProgress } = useScroll({
    target: listRef,
    offset: ['start 0.85', 'end 0.55'],
  });
  const reduced = useHydrationSafeReducedMotion();

  return (
    <section
      data-station
      id="opportunity"
      className="scroll-mt-24 px-5 py-24 sm:px-8 lg:px-12 lg:py-32"
    >
      <div
        className={`${styles.sheet} w-full max-w-[min(100%,46rem)] p-7 sm:p-10 lg:ml-auto lg:mr-[4vw] lg:p-11`}
      >
        <p className={`${styles.kicker}`} style={{ color: COPPER }}>
          <span className={styles.kickerMark} aria-hidden />
          02 — Findings
        </p>

        <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <h2
            className="max-w-[22ch] font-display text-[clamp(1.85rem,3.1vw,2.6rem)] font-semibold leading-[1.05] tracking-[-0.028em] text-balance"
            style={{ color: INK }}
          >
            Today&rsquo;s findings, already ranked
          </h2>
          <Link href="/dashboard" className={styles.ctaLink} style={{ color: PINE }}>
            Open the queue <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
        </div>

        <p className="mt-6 max-w-[60ch] text-[15.5px] leading-[1.7]" style={{ color: INK_SOFT }}>
          Every signal your site produces is weighed against the same three questions — how much
          is it worth, how confident are we, and what will it cost you. What survives arrives
          here, in order, with the reasoning attached
        </p>

        <ol ref={listRef} className="mt-8 border-t pt-2" style={{ borderColor: HAIRLINE }}>
          {OPPORTUNITIES.map((row, i) => (
            <FindingRow
              key={row.number}
              row={row}
              index={i}
              progress={scrollYProgress}
              reduced={reduced}
            />
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   03 — disciplines (open on the paper)
   ══════════════════════════════════════════════════════════════════════════ */

function CapabilitiesSection() {
  return (
    <section
      data-station
      id="capabilities"
      className={`${styles.scrimFull} scroll-mt-24 px-5 py-24 sm:px-8 lg:px-12 lg:py-32`}
    >
      <div className="mx-auto w-full max-w-[1280px]">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-[38rem]">
            <p className={`${styles.kicker}`} style={{ color: PINE }}>
              <span className={styles.kickerMark} aria-hidden />
              03 — Disciplines
            </p>
            <h2
              className="mt-5 max-w-[20ch] font-display text-[clamp(1.9rem,3.3vw,2.7rem)] font-semibold leading-[1.04] tracking-[-0.03em] text-balance"
              style={{ color: INK }}
            >
              Four disciplines, one growth engine
            </h2>
          </div>
          <Link href="/features" className={styles.ctaLink} style={{ color: INK }}>
            All features <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
        </div>

        <div className="mt-12 grid gap-x-10 gap-y-9 md:grid-cols-2">
          {PILLARS.map((p, i) => {
            const Icon = p.icon;
            return (
              <Reveal key={p.title} delay={i * 0.06} as="article">
                <div className="border-t pt-5" style={{ borderColor: HAIRLINE }}>
                  <div className="flex items-center justify-between gap-4">
                    <span className="flex items-center gap-3">
                      <Icon className="size-4" style={{ color: PINE }} aria-hidden />
                      <span className={`${styles.label}`} style={{ color: INK_SOFT }}>
                        {p.phase}
                      </span>
                    </span>
                    <span className={`${styles.figure} text-[11px] tracking-[0.16em]`} style={{ color: INK_MUTED }}>
                      {p.index}
                    </span>
                  </div>
                  <h3
                    className="mt-4 max-w-[24ch] font-display text-[clamp(1.3rem,2.1vw,1.65rem)] font-semibold leading-[1.16] tracking-[-0.022em] text-balance"
                    style={{ color: INK }}
                  >
                    {p.title}
                  </h3>
                  <p className="mt-3 max-w-[52ch] text-[14.5px] leading-[1.72]" style={{ color: INK_MUTED }}>
                    {p.description}
                  </p>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   04 — the loop: a pinned horizontal journey (desktop) / a stack (mobile)
   ══════════════════════════════════════════════════════════════════════════ */

function LoopCard({ step, index }: { step: (typeof WORKFLOW)[number]; index: number }) {
  return (
    <article className={`${styles.sheet} w-[76vw] max-w-[500px] shrink-0 p-6 sm:p-8`}>
      <div className="flex items-baseline justify-between gap-4 border-b pb-4" style={{ borderColor: HAIRLINE }}>
        <span className={`${styles.figure} text-[clamp(2rem,3.4vw,2.8rem)] font-semibold leading-none`} style={{ color: COPPER }}>
          {step.number}
        </span>
        <span className={`${styles.label}`} style={{ color: PINE }}>
          {step.phase}
        </span>
      </div>

      <h3
        className="mt-5 max-w-[18ch] font-serif text-[clamp(1.5rem,2.4vw,2rem)] font-normal leading-[1.08] tracking-[-0.022em] text-balance"
        style={{ color: INK }}
      >
        {step.title}
      </h3>
      <p className="mt-3 max-w-[44ch] text-[14.5px] leading-[1.68]" style={{ color: INK_SOFT }}>
        {step.description}
      </p>
      <p
        className="mt-5 border-l-2 pl-4 text-[13px] leading-[1.6]"
        style={{ color: INK_MUTED, borderColor: 'rgba(143,86,32,0.4)' }}
      >
        {step.note}
      </p>

      <p className={`${styles.label} mt-5`} style={{ color: INK_MUTED }}>
        Step {index + 1} of {WORKFLOW.length}
      </p>
    </article>
  );
}

function LoopSection() {
  const compact = useIsCompact();
  const reduced = useHydrationSafeReducedMotion();
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [shift, setShift] = useState(0);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end end'],
  });

  useEffect(() => {
    if (compact) return;
    const measure = () => {
      const track = trackRef.current;
      if (!track) return;
      const vw = window.innerWidth;
      setShift(Math.max(0, track.scrollWidth - vw + 72));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [compact]);

  const rawX = useTransform(scrollYProgress, [0, 1], [0, -shift]);
  const x = useSpring(rawX, { stiffness: 110, damping: 30, restDelta: 0.01 });
  const railScale = useTransform(scrollYProgress, [0, 1], ['0%', '100%']);

  /* ── compact: the same four steps, stacked ─────────────────────────── */
  if (compact) {
    return (
      <section
        ref={sectionRef}
        id="workflow"
        className="relative scroll-mt-24 px-5 py-24 sm:px-8 lg:px-12 lg:py-32"
      >
        <div data-station className="pointer-events-none absolute left-0 top-0 h-px w-px" aria-hidden />
        <div className={`${styles.scrimFull} mx-auto max-w-[900px]`}>
          <p className={`${styles.kicker}`} style={{ color: COPPER }}>
            <span className={styles.kickerMark} aria-hidden />
            04 — The loop
          </p>
          <h2
            className="mt-5 max-w-[16ch] font-serif text-[clamp(2rem,3.6vw,3.1rem)] font-normal leading-[1.02] tracking-[-0.028em] text-balance"
            style={{ color: INK }}
          >
            From raw signal to verified revenue
          </h2>
          <p className="mt-6 max-w-[46ch] text-[15.5px] leading-[1.72]" style={{ color: INK_SOFT }}>
            The same loop runs on every page: signals become briefs, briefs become reviewed
            drafts, drafts become published posts — and the results feed the next decision
          </p>

          <ol className="mt-12 space-y-6">
            {WORKFLOW.map((step, i) => (
              <Reveal key={step.number} delay={i * 0.05} as="li">
                <LoopCard step={step} index={i} />
              </Reveal>
            ))}
          </ol>
        </div>
      </section>
    );
  }

  /* ── wide: the journey runs sideways while the reader scrolls down ── */
  return (
    <section ref={sectionRef} id="workflow" className="relative h-[360vh] scroll-mt-24">
      <div data-station className="pointer-events-none absolute left-0 top-0 h-px w-px" aria-hidden />

      <div className="sticky top-0 flex h-[100svh] flex-col justify-center overflow-hidden">
        <div className="mx-auto w-full max-w-[1280px] px-5 sm:px-8 lg:px-12">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className={`${styles.kicker}`} style={{ color: COPPER }}>
                <span className={styles.kickerMark} aria-hidden />
                04 — The loop
              </p>
              <h2
                className="mt-4 max-w-[18ch] font-serif text-[clamp(2rem,3.8vw,3.4rem)] font-normal leading-[1.0] tracking-[-0.03em] text-balance"
                style={{ color: INK }}
              >
                From raw signal to verified revenue
              </h2>
            </div>
            <p className="max-w-[34ch] text-[14.5px] leading-[1.7]" style={{ color: INK_SOFT }}>
              Four steps. The same loop runs on every page — and each pass makes the next
              recommendation sharper for this site, and only this site
            </p>
          </div>
        </div>

        <div className="mt-9">
          <div className="mx-auto w-full max-w-[1280px] px-5 sm:px-8 lg:px-12">
            <div className="h-px w-full overflow-hidden" style={{ background: 'rgba(20,23,26,0.1)' }}>
              <motion.div
                className="h-full origin-left"
                style={{ scaleX: reduced ? 1 : railScale, background: COPPER }}
              />
            </div>
          </div>

          <motion.div
            ref={trackRef}
            className="mt-10 flex w-max gap-7 pl-5 sm:pl-8 lg:pl-12"
            style={{ x }}
          >
            {WORKFLOW.map((step, i) => (
              <LoopCard key={step.number} step={step} index={i} />
            ))}
            <div className="w-[12vw] shrink-0" aria-hidden />
          </motion.div>
        </div>
      </div>
    </section>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   05 — one engine
   ══════════════════════════════════════════════════════════════════════════ */

function OnePlatformSection() {
  return (
    <section id="why-one" className={`${styles.scrimFull} scroll-mt-24 px-5 py-24 sm:px-8 lg:px-12 lg:py-32`}>
      <div className="mx-auto grid max-w-[1280px] gap-4 lg:grid-cols-2">
        <Reveal>
          <div
            className="h-full border border-dashed p-7 sm:p-9"
            style={{ borderColor: 'rgba(20,23,26,0.24)' }}
          >
            <p className={`${styles.kicker}`} style={{ color: INK_MUTED }}>
              <span className={styles.kickerMark} aria-hidden />
              The patchwork
            </p>
            <ul className="mt-7 space-y-3.5">
              {PATCHWORK.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-3 text-[15px] leading-[1.6]"
                  style={{ color: INK_MUTED }}
                >
                  <span
                    className="mt-2 size-1 shrink-0 rounded-full"
                    style={{ background: 'rgba(20,23,26,0.3)' }}
                    aria-hidden
                  />
                  <span className="line-through" style={{ textDecorationColor: 'rgba(143,86,32,0.55)' }}>
                    {item}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </Reveal>

        <Reveal delay={0.08}>
          <div className="h-full border p-7 sm:p-9" style={{ borderColor: 'rgba(29,75,55,0.35)' }}>
            <p className={`${styles.kicker}`} style={{ color: PINE }}>
              <span className={styles.kickerMark} aria-hidden />
              The growth engine
            </p>
            <ul className="mt-7 space-y-3.5">
              {UNIFIED.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-3 text-[15px] leading-[1.6]"
                  style={{ color: INK_SOFT }}
                >
                  <Check className="mt-0.5 size-4 shrink-0" style={{ color: PINE }} aria-hidden />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <Link href="/signup" className={`${styles.ctaPrimary} mt-8`} data-magnetic>
              Start the loop
              <ArrowUpRight className="size-4" aria-hidden />
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   06 — outcomes
   ══════════════════════════════════════════════════════════════════════════ */

function OutcomesSection() {
  return (
    <section
      data-station
      id="growth-outcomes"
      className="scroll-mt-24 px-5 py-24 sm:px-8 lg:px-12 lg:py-32"
    >
      <div
        className={`${styles.sheet} w-full max-w-[min(100%,44rem)] p-7 sm:p-10 lg:ml-auto lg:mr-[4vw] lg:p-11`}
      >
        <p className={`${styles.kicker}`} style={{ color: PINE }}>
          <span className={styles.kickerMark} aria-hidden />
          05 — Outcomes
        </p>
        <h2
          className="mt-5 max-w-[20ch] font-display text-[clamp(1.85rem,3.1vw,2.6rem)] font-semibold leading-[1.04] tracking-[-0.028em] text-balance"
          style={{ color: INK }}
        >
          What the loop is actually for
        </h2>

        <div className="mt-9 border-t" style={{ borderColor: HAIRLINE }}>
          {OUTCOMES.map((o) => (
            <article key={o.title} className="border-b py-7 last:border-b-0" style={{ borderColor: HAIRLINE }}>
              <h3
                className="max-w-[26ch] font-display text-[clamp(1.2rem,2vw,1.5rem)] font-semibold leading-[1.2] tracking-[-0.02em] text-balance"
                style={{ color: INK }}
              >
                {o.title}
              </h3>
              <p className="mt-2.5 max-w-[58ch] text-[14.5px] leading-[1.72]" style={{ color: INK_MUTED }}>
                {o.body}
              </p>
              <p className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
                <span className={`${styles.label}`} style={{ color: COPPER }}>
                  {o.kicker}
                </span>
                <Link href={o.href} className={styles.ctaLink} style={{ color: PINE }}>
                  {o.cta} <ArrowUpRight className="size-3.5" aria-hidden />
                </Link>
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   07 — the command desk
   ══════════════════════════════════════════════════════════════════════════ */

function PreviewBar({
  label,
  percent,
  index,
  progress,
  reduced,
}: {
  label: string;
  percent: number;
  index: number;
  progress: MotionValue<number>;
  reduced: boolean;
}) {
  const width = useTransform(
    progress,
    [0.06 + index * 0.07, 0.26 + index * 0.07],
    ['0%', `${percent}%`],
  );

  return (
    <li className="flex items-center gap-4 border-b py-3.5 last:border-b-0" style={{ borderColor: 'rgba(20,23,26,0.1)' }}>
      <span className={`${styles.figure} w-6 shrink-0 text-[11px]`} style={{ color: PINE }}>
        {String(index + 1).padStart(2, '0')}
      </span>
      <span className="min-w-0 flex-1 truncate text-[13.5px]" style={{ color: INK_SOFT }}>
        {label}
      </span>
      <span className="w-20 shrink-0 sm:w-36">
        <span className="block h-[3px] overflow-hidden" style={{ background: 'rgba(20,23,26,0.1)' }}>
          <motion.span
            className="block h-full"
            style={{
              width: reduced ? `${percent}%` : width,
              background: `linear-gradient(90deg, ${PINE}, ${COPPER})`,
            }}
          />
        </span>
      </span>
    </li>
  );
}

function CommandDeskSection({ reduced }: { reduced: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.85', 'end 0.45'] });
  const smooth = useSpring(scrollYProgress, { stiffness: 90, damping: 28, restDelta: 0.0005 });

  return (
    <section
      data-station
      id="dashboard"
      className="scroll-mt-24 px-5 py-24 sm:px-8 lg:px-12 lg:py-32"
      aria-label="Command desk preview"
    >
      <div className={`${styles.sheet} w-full max-w-[min(100%,47rem)] p-6 sm:p-9 lg:ml-[3vw] lg:p-10`}>
        <p className={`${styles.kicker}`} style={{ color: COPPER }}>
          <span className={styles.kickerMark} aria-hidden />
          06 — The command desk
        </p>
        <h2
          className="mt-5 max-w-[26ch] font-display text-[clamp(1.7rem,2.9vw,2.35rem)] font-semibold leading-[1.06] tracking-[-0.028em] text-balance"
          style={{ color: INK }}
        >
          Where the loop reports back
        </h2>

        {/* a console plate pasted onto the page */}
        <div
          ref={ref}
          className="mt-7 overflow-hidden border"
          style={{ borderColor: 'rgba(20,23,26,0.16)', background: '#FCFBF7' }}
        >
          <div
            className="flex items-center gap-3 border-b px-5 py-3"
            style={{ borderColor: HAIRLINE, background: 'rgba(20,23,26,0.025)' }}
          >
            <span className="flex gap-1.5" aria-hidden>
              <span className="size-1.5 rounded-full" style={{ background: 'rgba(20,23,26,0.24)' }} />
              <span className="size-1.5 rounded-full" style={{ background: 'rgba(20,23,26,0.24)' }} />
              <span className="size-1.5 rounded-full" style={{ background: 'rgba(20,23,26,0.24)' }} />
            </span>
            <span className={`${styles.label}`} style={{ color: INK_MUTED }}>
              Growth command · today
            </span>
          </div>

          <div className="p-6 sm:p-8">
            <div className="grid gap-5 sm:grid-cols-3">
              {[
                { label: 'Verified revenue · 30d', value: '$4,180', money: true },
                { label: 'Open opportunities', value: '12', money: false },
                { label: 'Pages needing review', value: '4', money: false },
              ].map((m) => (
                <div key={m.label} className="border-t pt-3.5" style={{ borderColor: 'rgba(143,86,32,0.28)' }}>
                  <p
                    className={`${styles.figure} text-[clamp(1.35rem,1.9vw,1.7rem)] font-semibold`}
                    style={{ color: m.money ? COPPER : INK }}
                  >
                    {m.value}
                  </p>
                  <p className={`${styles.label} mt-2 leading-[1.6]`} style={{ color: INK_MUTED }}>
                    {m.label}
                  </p>
                </div>
              ))}
            </div>

            <p className={`${styles.label} mt-8`} style={{ color: INK_MUTED }}>
              Decision queue
            </p>
            <ul className="mt-2">
              {PREVIEW_BARS.map((b, i) => (
                <PreviewBar
                  key={b.label}
                  label={b.label}
                  percent={b.percent}
                  index={i}
                  progress={smooth}
                  reduced={reduced}
                />
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   the instruments
   ══════════════════════════════════════════════════════════════════════════ */

function FreeToolsSection({ tools, toolCount }: { tools: Tool[]; toolCount: number }) {
  return (
    <section id="free-tools" className={`${styles.scrimFull} scroll-mt-24 px-5 py-24 sm:px-8 lg:px-12 lg:py-32`}>
      <div className="mx-auto max-w-[1280px]">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-[34rem]">
            <p className={`${styles.kicker}`} style={{ color: PINE }}>
              <span className={styles.kickerMark} aria-hidden />
              The instruments
            </p>
            <h2
              className="mt-5 max-w-[22ch] font-display text-[clamp(1.9rem,3.3vw,2.7rem)] font-semibold leading-[1.04] tracking-[-0.03em] text-balance"
              style={{ color: INK }}
            >
              {toolCount} instruments, usable before you sign up
            </h2>
          </div>
          <Link href="/free-tools" className={styles.ctaLink} style={{ color: INK }}>
            Browse all <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
        </div>

        <ul className="mt-12 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {tools.map((tool, i) => (
            <Reveal key={tool.slug} delay={i * 0.05} as="li">
              <Tilt>
                <Link
                  href={tool.href}
                  className="group block border-t pt-5 transition-transform duration-200"
                  style={{ borderColor: HAIRLINE }}
                >
                  <span className={`${styles.figure} text-[11px] tracking-[0.12em]`} style={{ color: INK_MUTED }}>
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <h3
                    className="mt-3 font-display text-[1.15rem] font-semibold leading-[1.25] tracking-[-0.016em]"
                    style={{ color: INK }}
                  >
                    {tool.title}
                  </h3>
                  <p className="mt-2 text-[14px] leading-[1.68]" style={{ color: INK_MUTED }}>
                    {tool.description}
                  </p>
                  <span
                    className={`${styles.label} mt-4 inline-flex items-center gap-1.5`}
                    style={{ color: PINE }}
                  >
                    Run it
                    <ArrowUpRight
                      className="size-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                      aria-hidden
                    />
                  </span>
                </Link>
              </Tilt>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   the ledger — pricing
   ══════════════════════════════════════════════════════════════════════════ */

function PricingSection({ plans }: { plans: Plan[] }) {
  return (
    <section
      data-station
      id="pricing"
      className="scroll-mt-24 px-5 py-24 sm:px-8 lg:px-12 lg:py-32"
    >
      <div className={`${styles.sheet} mx-auto max-w-[1180px] p-7 sm:p-10 lg:p-12`}>
        <p className={`${styles.kicker}`} style={{ color: COPPER }}>
          <span className={styles.kickerMark} aria-hidden />
          07 — The ledger
        </p>

        <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <h2
            className="max-w-[20ch] font-display text-[clamp(1.9rem,3.3vw,2.8rem)] font-semibold leading-[1.03] tracking-[-0.03em] text-balance"
            style={{ color: INK }}
          >
            Priced on volume, not on features
          </h2>
          <p className="max-w-[34ch] text-[14.5px] leading-[1.7]" style={{ color: INK_MUTED }}>
            Every plan includes the full library of free SEO &amp; GEO tools. You pay when you
            need more volume, more sites, or autopilot publishing
          </p>
        </div>

        <div className={`${styles.priceTable} mt-10`}>
          <div className={`${styles.priceHead}`}>
            {['Plan', 'AI credits', 'Sites', 'Publishing', 'Monthly'].map((h) => (
              <span key={h} className={`${styles.label}`} style={{ color: INK_MUTED }}>
                {h}
              </span>
            ))}
          </div>

          {plans.map((plan) => {
            const featured = plan.id === 'pro';
            const sites = plan.maxSites === null ? 'Unlimited' : String(plan.maxSites);
            return (
              <div
                key={plan.id}
                className={`${styles.priceRow}`}
                data-featured={featured ? 'true' : 'false'}
              >
                <div className={`${styles.priceCell}`} data-label="Plan">
                  <span className={`${styles.label}`} style={{ color: featured ? PINE : INK_MUTED }}>
                    {plan.name}
                  </span>
                  <span className="block text-[13px] leading-[1.55]" style={{ color: INK_MUTED }}>
                    {plan.description}
                  </span>
                </div>

                <div className={`${styles.priceCell}`} data-label="AI credits">
                  <span className={`${styles.figure} text-[1.05rem]`} style={{ color: INK }}>
                    {plan.creditsPerMonth.toLocaleString('en-US')}
                  </span>
                </div>

                <div className={`${styles.priceCell}`} data-label="Sites">
                  <span className={`${styles.figure} text-[1.05rem]`} style={{ color: INK }}>
                    {sites}
                  </span>
                </div>

                <div className={`${styles.priceCell}`} data-label="Publishing">
                  <span
                    className="text-[13.5px] leading-[1.5]"
                    style={{ color: plan.autoPublish ? PINE : INK_MUTED }}
                  >
                    {plan.autoPublish ? 'Autopilot WordPress' : 'Manual, with approval'}
                  </span>
                </div>

                <div className={`${styles.priceCell}`} data-label="Monthly">
                  <span
                    className={`${styles.figure} text-[1.9rem] font-semibold`}
                    style={{ color: featured ? COPPER : INK }}
                  >
                    ${plan.priceMonthly}
                    <span className="ml-1 text-[12px] font-normal" style={{ color: INK_MUTED }}>
                      /mo
                    </span>
                  </span>
                </div>

                <div className={`${styles.priceAction}`}>
                  <Link
                    href="/signup"
                    className={featured ? styles.ctaInk : styles.ctaGhost}
                    style={
                      featured
                        ? undefined
                        : {
                            color: INK,
                            borderColor: 'rgba(20,23,26,0.28)',
                            background: 'transparent',
                          }
                    }
                  >
                    {plan.priceMonthly === 0 ? 'Start free' : `Choose ${plan.name}`}
                  </Link>
                </div>
              </div>
            );
          })}
        </div>

        <p className={`${styles.label} mt-5`} style={{ color: INK_MUTED }}>
          All prices in USD · Cancel anytime · No credit card to start
        </p>
      </div>
    </section>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   questions
   ══════════════════════════════════════════════════════════════════════════ */

function FaqSection() {
  return (
    <section id="faq" className="scroll-mt-24 px-5 py-24 sm:px-8 lg:px-12 lg:py-32">
      <div
        className={`${styles.sheet} mx-auto grid max-w-[1180px] gap-12 p-7 sm:p-10 lg:grid-cols-[minmax(0,20rem)_1fr] lg:gap-16 lg:p-12`}
      >
        <Reveal>
          <div>
            <p className={`${styles.kicker}`} style={{ color: PINE }}>
              <span className={styles.kickerMark} aria-hidden />
              Questions
            </p>
            <h2
              className="mt-5 max-w-[16ch] font-display text-[clamp(1.7rem,2.9vw,2.4rem)] font-semibold leading-[1.06] tracking-[-0.028em] text-balance"
              style={{ color: INK }}
            >
              Questions a publisher should ask
            </h2>
            <p className="mt-5 max-w-[34ch] text-[15px] leading-[1.72]" style={{ color: INK_MUTED }}>
              If something here is not answered, ask us directly — we answer the ones we cannot
              yet prove
            </p>
            <Link href="/contact" className={`${styles.ctaLink} mt-6`} style={{ color: PINE }}>
              Ask a question <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        </Reveal>

        <Reveal delay={0.08}>
          <div className="border-t" style={{ borderColor: HAIRLINE }}>
            {FAQS.map((f) => (
              <details key={f.q} className={styles.details}>
                <summary
                  className="py-5 font-display text-[1.02rem] font-semibold leading-[1.4] tracking-[-0.012em]"
                  style={{ color: INK }}
                >
                  <span className="min-w-0">{f.q}</span>
                  <Plus className={`${styles.faqIcon} size-4`} style={{ color: PINE }} aria-hidden />
                </summary>
                <p className="max-w-[68ch] pb-5 text-[14.5px] leading-[1.78]" style={{ color: INK_MUTED }}>
                  {f.a}
                </p>
              </details>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   launch
   ══════════════════════════════════════════════════════════════════════════ */

function ClosingCTA() {
  return (
    <section data-station id="cta" className={`${styles.scrimFull} scroll-mt-24 px-5 pb-28 pt-10 sm:px-8 lg:px-12`}>
      <Reveal>
        <div className="mx-auto max-w-[900px] text-center">
          <p className={`${styles.kicker} justify-center`} style={{ color: COPPER }}>
            <span className={styles.kickerMark} aria-hidden />
            08 — Launch
          </p>
          <h2
            className="mt-7 font-serif text-[clamp(2.2rem,5.2vw,4.2rem)] font-normal leading-[1.0] tracking-[-0.032em] text-balance"
            style={{ color: INK }}
          >
            Start the loop on your own data
          </h2>
          <p className="mx-auto mt-6 max-w-[56ch] text-[16.5px] leading-[1.7]" style={{ color: INK_SOFT }}>
            Connect one site and BlogPilot starts weighing your real search demand, competitor
            gaps and revenue — then tells you what to publish first. No credit card to begin
          </p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <Link href="/signup" className={styles.ctaPrimary} data-magnetic>
              Start free
              <ArrowUpRight className="size-4" aria-hidden />
            </Link>
            <Link href="/free-tools" className={styles.ctaGhost} data-magnetic>
              Try the free tools first
            </Link>
          </div>
          <p
            className={`${styles.label} mt-8 inline-block border-t pt-5`}
            style={{ color: INK_MUTED, borderColor: HAIRLINE }}
          >
            10 AI credits · 1 site · 49 free tools
          </p>
        </div>
      </Reveal>
    </section>
  );
}

function LandingFooter({ year }: { year: number }) {
  return (
    <footer className="border-t px-5 pb-10 pt-14 sm:px-8 lg:px-12" style={{ borderColor: HAIRLINE }}>
      <div className="mx-auto max-w-[1280px]">
        <div className="grid gap-10 md:grid-cols-[minmax(0,22rem)_1fr]">
          <div>
            <Link
              href="/"
              aria-label="BlogPilot home"
              className="font-display text-[1.6rem] font-semibold tracking-[-0.03em]"
              style={{ color: INK }}
            >
              BlogPilot<span style={{ color: COPPER }}>.</span>
            </Link>
            <p className="mt-3 max-w-[38ch] text-[13.5px] leading-[1.72]" style={{ color: INK_MUTED }}>
              An AI SEO and revenue growth engine for publishers who want compounding organic
              traffic, not more content
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
            {FOOTER_GROUPS.map((g) => (
              <div key={g.title}>
                <p className={`${styles.label}`} style={{ color: INK_MUTED }}>
                  {g.title}
                </p>
                <ul className="mt-4 space-y-2.5">
                  {g.links.map((l) => (
                    <li key={l.href + l.label}>
                      <Link
                        href={l.href}
                        className="text-[14px] underline-offset-4 transition-colors hover:text-black"
                        style={{ color: INK_SOFT }}
                      >
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div
          className="mt-12 flex flex-col gap-2 border-t pt-6 sm:flex-row sm:items-center sm:justify-between"
          style={{ borderColor: HAIRLINE }}
        >
          <p className={`${styles.label}`} style={{ color: INK_MUTED }}>
            © {year} BlogPilot. All rights reserved.
          </p>
          <p className={`${styles.label}`} style={{ color: INK_MUTED }}>
            Built for publishers who read their own numbers
          </p>
        </div>
        <div className="mt-5">
          <CookieSettingsTrigger className="text-[11px] font-medium uppercase tracking-[0.14em] underline underline-offset-4" />
        </div>
      </div>
    </footer>
  );
}

/* ------------------------------------------------------------------ *
 * Chapter rail — fixed furniture that tracks the reader.
 * ------------------------------------------------------------------ */

function ChapterRail({ chapter }: { chapter: number }) {
  return (
    <nav aria-label="Chapters" className={styles.railWrap}>
      {RAIL.map((item, i) => (
        <a key={item.num} href={item.href} data-active={chapter === i} className={styles.railItem}>
          <span className={styles.railLabel}>{item.label}</span>
          <span className={styles.railNum}>{item.num}</span>
          <span className={styles.railTick} aria-hidden />
        </a>
      ))}
    </nav>
  );
}

/* ------------------------------------------------------------------ *
 * Shell — owns the fixed world, the smooth scroll link, and the
 * page-level scroll progress that drives the camera.
 * ------------------------------------------------------------------ */

function WorldShell({
  tools,
  plans,
  year,
  toolCount,
}: {
  tools: Tool[];
  plans: Plan[];
  year: number;
  toolCount: number;
}) {
  const reduced = useHydrationSafeReducedMotion();
  const { velocity } = useSmoothScroll();
  const { scrollYProgress } = useScroll();
  const cameraProgress = useSpring(scrollYProgress, {
    stiffness: 55,
    damping: 26,
    restDelta: 0.0004,
  });

  const chapter = useSectionSpy();

  return (
    <div className={`${styles.world} relative min-h-screen overflow-x-clip font-sans antialiased`}>
      {/* Static first-paint world (also the reduced-motion / no-WebGL world) */}
      <div className={`fixed inset-0 -z-10 ${styles.worldFallback}`} aria-hidden />

      {/* The live world */}
      <WorldCanvas progress={cameraProgress} velocity={velocity} />

      {/* a breath of air over the table */}
      <div className={`pointer-events-none fixed inset-0 z-[5] ${styles.worldVeil}`} aria-hidden />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_JSONLD) }}
      />

      <ChapterRail chapter={chapter} />

      <div className="relative z-10">
        <HeroSection />
        <RecordBand toolCount={toolCount} />
        <FindingsSection />
        <CapabilitiesSection />
        <LoopSection />
        <OnePlatformSection />
        <OutcomesSection />
        <CommandDeskSection reduced={reduced} />
        <FreeToolsSection tools={tools} toolCount={toolCount} />
        <PricingSection plans={plans} />
        <FaqSection />
        <ClosingCTA />
        <LandingFooter year={year} />
      </div>

      <div className={styles.grainOverlay} aria-hidden />
      <WorldCursor />
    </div>
  );
}

export function LandingWorld({
  tools,
  plans,
  year: initialYear,
  toolCount,
}: {
  tools: Tool[];
  plans: Plan[];
  year: number;
  toolCount: number;
}) {
  const reduced = useHydrationSafeReducedMotion();
  /* RULE 7: the year crosses over through the hydration-safe hook. */
  const year = useCurrentYear(initialYear);

  return (
    <MotionConfig reducedMotion="user">
      <SmoothScrollProvider enabled={!reduced}>
        <WorldShell tools={tools} plans={plans} year={year} toolCount={toolCount} />
      </SmoothScrollProvider>
    </MotionConfig>
  );
}
