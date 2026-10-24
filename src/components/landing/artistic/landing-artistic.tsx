'use client';

/**
 * The marketing surface. This layer emits static, crawlable div and has no
 * canvas pixels: the painted valley artwork, the WebGL growth field and the
 * bespoke cursor each compose on top of it once they load, and prefers-reduced-motion
 * and a missing WebGL context both leave exactly this layer as the experience.
 *
 * `progress` is read through `.get()` inside the scene's own frame callback
 * rather than through React state, so scroll never triggers a re-render.
 */
import * as React from 'react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import {
  motion,
  useInView,
  useScroll,
  useSpring,
  useTransform,
  useMotionTemplate,
  MotionConfig,
} from 'framer-motion';
import { ArrowUpRight, Check } from 'lucide-react';
import { useHydrationSafeReducedMotion } from '@/hooks/use-hydration-safe-reduced-motion';
import { useCurrentYear } from '@/hooks/use-hydration-safe-time';
import { SmoothScrollProvider, useSmoothScroll } from './smooth-scroll-provider';
import { HeroField } from './hero-field';
import { CursorField } from './cursor-field';
import { AssemblyStage } from './assembly-stage';
import { GrowthThread } from './growth-thread';
import { SignalField } from './signal-field';
import styles from './landing-artistic.module.css';

import type { MotionValue } from 'framer-motion';

/* ══════════════════════════════════════════════════════════════════════════
   THE ASSAY OFFICE — landing

   The marketing surface for a product that weighs raw search signal, tests it,
   and certifies what is worth publishing. So the page is a working assay
   office rather than a product tour: every section shows the office doing its
   job on real-shaped material, and the one dramatic surface (the pricing tier)
   is an ink sheet rather than a gradient card.

   Palette, matching `paper-design-system.css`:
     ground  #F4F4F1   unbleached rag paper — the desk
     sheet   #FFFFFF   a pressed sheet laid on it — cards, sections
     ink     #111614   warm near-black
     stamp   #1D4B37   forest ink — action, identity, the one CTA per view
     assay   #8F5A14   burnt amber — MONEY ONLY (the featured plan, revenue)
   Type, three voices (see app/layout.tsx):
     Archivo   working voice — body, UI
     Spectral  certifying voice — mastheads, headlines
     Plex Mono measuring voice — every figure, label, index
   ══════════════════════════════════════════════════════════════════════════ */

const INK = '#111614';
const STAMP = '#1D4B37';
const STAMP_DEEP = '#123527';
const ASSAY = '#8F5A14';
const ASSAY_DEEP = '#8F5A14';
const ASSAY_LIGHT = '#A9741F';
const ASSAY_PALE = '#E5C99A';
const ASSAY_RING = '#C9A96B';
const GROUND = '#F4F4F1';
const SHEET = '#FFFFFF';
const SHEET_2 = '#F0F1ED';
const RULE = '#E2E3DE';
const INK_SOFT = '#4A4A3E';
const MUTED = '#666B66';

type RevealTag = 'div' | 'li' | 'article';

/* ------------------------------------------------------------------ *
 * Reveal — one scroll-linked entrance used across every section.
 * `whileInView` fires once per element and is disabled entirely under
 * reduced motion, so the reduced-motion path renders the final state.
 * ------------------------------------------------------------------ */
/**
 * Arm a scroll entrance without touching React state.
 *
 * Contract: the element renders and hydrates in its FINAL, visible state. If
 * the element is already in the viewport, or the visitor prefers reduced
 * motion, this function does nothing at all. Only an element measured to be
 * below the fold is hidden and then revealed.
 *
 * That ordering is the whole point. An entrance animation that starts from
 * `opacity: 0` in the server HTML bets the most important line of copy on
 * an observer firing; when it does not, the visitor gets a blank page. This
 * version cannot lose that bet, because the losing state is never painted.
 */
function useArmedReveal(
  ref: React.RefObject<HTMLElement | null>,
  { from, duration = 700, delay = 0 }: { from: Keyframe; duration?: number; delay?: number },
) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const reduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    // Already on screen: leave the rendered state alone.
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return;

    el.style.setProperty('will-change', 'transform, opacity');
    for (const [prop, value] of Object.entries(from)) {
      el.style.setProperty(prop, String(value));
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          observer.disconnect();
          el.style.removeProperty('will-change');
          el.animate(
            [
              from as Keyframe,
              { transform: 'none', opacity: '1' },
            ],
            {
              duration,
              delay,
              easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
              fill: 'forwards',
            },
          );
        }
      },
      { rootMargin: '0px 0px -6% 0px' },
    );
    observer.observe(el);

    return () => {
      observer.disconnect();
      el.style.removeProperty('will-change');
      for (const prop of Object.keys(from)) el.style.removeProperty(prop);
    };
  }, [ref, from, duration, delay]);
}

function Reveal({
  children,
  delay = 0,
  y = 26,
  className,
  as = 'div',
}: {
  children: React.ReactNode;
  delay?: number;
  y?: number;
  className?: string;
  as?: RevealTag;
}) {
  const Component = as === 'li' ? motion.li : as === 'article' ? motion.article : motion.div;
  const ref = useRef<HTMLElement>(null);

  const from = useMemo(() => ({ opacity: 0, transform: `translateY(${y}px)` }), [y]);
  useArmedReveal(ref, { from, delay });

  return (
    <Component ref={ref as never} className={className}>
      {children}
    </Component>
  );
}

function KineticWords({ text, className }: { text: string; className?: string }) {
  return (
    <span className={className}>
      {text.split(' ').map((word, index) => (
        <React.Fragment key={`${index}-${word}`}>
          {index > 0 ? ' ' : null}
          <MaskedWord word={word} delay={index * 0.05} />
        </React.Fragment>
      ))}
    </span>
  );
}

/* Real text in the server HTML, inside an overflow wrapper that only ever
   masks it. Splitting happens during render, not in an effect, so the SSR DOM
   is already final and line breaking, screen-reader output and search
   indexing behave as if the heading had been written normally. */
function MaskedWord({ word, delay }: { word: string; delay: number }) {
  const ref = useRef<HTMLSpanElement>(null);

  const from = useMemo(() => ({ opacity: 0, transform: 'translateY(112%)' }), []);
  useArmedReveal(ref, { from, delay });

  return (
    <span className="inline-block overflow-hidden pb-[.16em] -mb-[.16em] align-bottom" ref={ref}>
      {word}
    </span>
  );
}

/* ------------------------------------------------------------------ *
 * Hero — the type IS the artwork.
 *
 * The previous hero put a painted fantasy landscape behind the headline and
 * animated the words up from a mask. Both were wrong, and for the same
 * reason: neither was the product. A generated landscape is the single
 * loudest "this page was assembled" signal on the internet right now, and an
 * entrance animation on the most important line of copy is a bet that the
 * browser will run it — a bet that costs you the headline when it loses.
 *
 * So: no decorative image, and no animation gating the text. The headline is
 * visible in the server HTML and stays visible. What moves is the TYPE
 * itself — Bricolage Grotesque carries optical-size and weight axes, so the
 * letterforms physically change as the page scrolls, from a wide, light,
 * editorial cut at the top of the viewport to a tight, heavy, condensed one.
 * That is the "expressive variable typography" move, and it is real
 * typography doing real work rather than an effect laid on top.
 *
 * The right-hand column is not a mockup of a screenshot. It is the actual
 * shape of a real session: the ranked decision queue with the money figure
 * on it. Prove the mechanism instead of describing it.
 * ------------------------------------------------------------------ */
function HeroSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const reduced = useHydrationSafeReducedMotion();

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end start'],
  });
  const smooth = useSpring(scrollYProgress, { stiffness: 70, damping: 24, restDelta: 0.001 });

  /* The variable-font moment. opsz drives the true optical-size cut (the
     face changes letterform, not just weight), wght and wdth close the
     headline down as the reader leaves. All three ride the same eased value
     so they cannot desync. */
  const opsz = useTransform(smooth, [0, 1], [96, 28]);
  const wght = useTransform(smooth, [0, 1], [420, 780]);
  const wdth = useTransform(smooth, [0, 1], [100, 88]);

  const copyY = useTransform(smooth, [0, 1], [0, -70]);
  const copyOpacity = useTransform(smooth, [0, 0.55], [1, 0]);
  const queueY = useTransform(smooth, [0, 1], [0, 34]);

  /* A MotionValue cannot be read in a render body (that is an impure
     render, and it would re-run on every scroll frame). `useMotionTemplate`
     is the supported way to interpolate several motion values into ONE css
     string, which is what font-variation-settings needs: framer can drive
     `fontSize` or `transform` on its own, but not a compound string. */
  const variation = useMotionTemplate`"opsz" ${opsz}, "wght" ${wght}, "wdth" ${wdth}`;
  /* `fontOpticalSizing` is annotated rather than left to inference: the
     ternary would widen it to `string`, which CSSProperties rejects. */
  const displayVar = (
    reduced
      ? { fontVariationSettings: '"opsz" 96, "wght" 520, "wdth" 100' }
      : { fontVariationSettings: variation }
  ) as React.CSSProperties;
  displayVar.fontOpticalSizing = 'none';

  return (
    <section
      ref={sectionRef}
      className="relative isolate overflow-hidden border-b"
      style={{ background: '#F4F4F1', borderColor: '#E2E3DE' }}
    >
      {/* The signal field sits BEHIND the type and never in front of it. The
          headline column keeps a clear band, so no amount of drift can cost
          the h1 a single unit of contrast. */}
      <SignalField />

      <div className="mx-auto grid w-full max-w-[1440px] gap-12 px-5 pb-20 pt-28 sm:px-8 lg:grid-cols-12 lg:gap-10 lg:px-12 lg:pb-28 lg:pt-36">
        {/* ── The headline column ── */}
        <motion.div
          className="lg:col-span-7 xl:col-span-7"
          style={reduced ? undefined : { y: copyY, opacity: copyOpacity }}
        >
          <p className="flex items-center gap-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.16em]">
            <span className="status-dot working relative inline-block" aria-hidden />
            <span style={{ color: '#1D4B37' }}>AI SEO &amp; revenue platform</span>
          </p>

          {/* Display face, not a utility class: the variation settings are
              animated, so they cannot live in a Tailwind class. */}
          <motion.h1
            className="mt-7 font-display text-[clamp(3rem,8.2vw,7.25rem)] leading-[0.86] tracking-[-0.045em] text-balance"
            style={{ ...displayVar, color: '#111614' }}
          >
            Content that ranks.
            <br />
            <span style={{ color: '#1D4B37' }}>Then it earns.</span>
          </motion.h1>

          <p
            className="mt-9 max-w-[46ch] text-[17px] leading-[1.6] sm:text-[18px]"
            style={{ color: '#4A504C' }}
          >
            BlogPilot weighs the signals your site already sends — search demand, competitor
            gaps, AI citations, your Search Console and affiliate revenue — then tells you what to
            publish first, and why it should pay.
          </p>

          <div className="mt-10 flex flex-wrap items-center gap-3">
            {/* Square, solid, one per view. Not a gradient pill. */}
            <Link
              href="/signup"
              className="inline-flex h-12 items-center justify-center px-7 text-[15px] font-semibold text-white transition-transform duration-150 hover:-translate-y-px"
              style={{ background: '#1D4B37', border: '1px solid #1D4B37' }}
            >
              Start free
            </Link>
            <Link
              href="/free-tools"
              className="inline-flex h-12 items-center justify-center px-7 text-[15px] font-semibold transition-colors duration-150"
              style={{ background: 'transparent', border: '1px solid #C3C6BC', color: '#111614' }}
            >
              49 free tools
            </Link>
          </div>

          <p
            className="mt-8 font-mono text-[11px] uppercase tracking-[0.14em]"
            style={{ color: '#666B66' }}
          >
            No credit card · 10 AI credits · 1 site
          </p>
        </motion.div>

        {/* ── The figure ──
            Assembled and rotated, so it is unmistakably three-dimensional in
            the first frame, and it pulls itself apart along its own axis as
            the reader scrolls. This is the page's one authored motion moment. */}
        <div className="lg:col-span-5 xl:col-span-5">
          <AssemblyStage />
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ *
 * Trust band — the header figures, then the running list.
 * ------------------------------------------------------------------ */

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

function useCountUp(target: number, start: boolean, duration = 1600) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!start) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      // ease-out: fast arrival, long settle — matches the rest of the page.
      setValue(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, start, duration]);
  return value;
}

function AnimatedFigure({ value, label, start }: { value: string; label: string; start: boolean }) {
  const numeric = parseInt(value.replace(/[^0-9]/g, ''), 10);
  const grouped = value.includes(',');
  const animated = useCountUp(Number.isNaN(numeric) ? 0 : numeric, start);
  /* Format the whole animated number rather than splicing it into the
     template: replacing the leading digit of "2,000" with a count that runs
     to 2000 rendered "2000,000". */
  const shown = Number.isNaN(numeric)
    ? value
    : grouped
      ? animated.toLocaleString('en-US')
      : String(animated);
  return (
    <div className="border-t pt-4" style={{ borderColor: INK }}>
      <p className="font-mono text-[clamp(1.6rem,2.4vw,2.1rem)] font-semibold leading-none tabular-nums" style={{ color: INK }}>
        {shown}
      </p>
      <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.13em]" style={{ color: MUTED }}>
        {label}
      </p>
    </div>
  );
}

function TrustBand({ toolCount }: { toolCount: number }) {
  const reduced = useHydrationSafeReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  /* IntersectionObserver instead of a scroll-derived boolean: the
     useTransform([false, true]) + .on('change') chain never fired, so every
     figure sat at 0. Reveal's whileInView already proves observer triggers
     work with the smooth-scroll provider. */
  const inView = useInView(ref, { amount: 0.3 });

  return (
    <section ref={ref} className="border-y px-5 py-12 sm:px-8 lg:px-12" style={{ background: SHEET, borderColor: RULE }}>
      <div className="mx-auto max-w-[1260px]">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST_FIGURES.map((f) => (
            <Reveal key={f.label}>
              <AnimatedFigure value={f.value} label={f.label} start={reduced ? true : inView} />
            </Reveal>
          ))}
        </div>

        <Reveal delay={0.1}>
          <p className="mt-10 max-w-[62ch] text-[15px] leading-[1.75]" style={{ color: INK_SOFT }}>
            {toolCount} instruments, no account required — plus a Free plan with 10 AI credits and one
            connected site, so the loop can start today without a card.
          </p>
        </Reveal>

        {/* The running list pauses on hover so a visitor can actually read a
            word before it leaves. Duplicated once for a seamless wrap. */}
        <div className="relative mt-9 overflow-hidden border-y py-3.5" style={{ borderColor: RULE }}>
          <div
            className="flex w-max gap-8 whitespace-nowrap font-mono text-[12px] uppercase tracking-[0.14em]"
            style={{
              color: MUTED,
              animation: reduced ? undefined : 'bp-marquee 34s linear infinite',
            }}
          >
            {[...TRUST_WORDS, ...TRUST_WORDS].map((w, i) => (
              <span key={`${w}-${i}`} className="inline-flex items-center gap-8">
                {w}
                <span className="size-1" style={{ background: ASSAY_RING }} aria-hidden />
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ *
 * Section heading — the certifying voice, on the paper.
 * ------------------------------------------------------------------ */
function SectionHeading({
  title,
  id,
  action,
  center = false,
}: {
  kicker?: string;
  title: string;
  id?: string;
  action?: React.ReactNode;
  center?: boolean;
}) {
  return (
    <div
      id={id}
      className={`flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between ${center ? 'text-center sm:flex-col sm:items-center' : ''}`}
    >
      <h2 className="max-w-[19ch] font-display text-[clamp(1.9rem,3.6vw,3rem)] font-semibold leading-[1.02] tracking-[-0.025em] text-balance" style={{ color: INK }}>
        {title}
      </h2>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * The dossier — what the office actually produced today.
 *
 * Demonstrative content: these are the shapes of real findings, authored so the
 * page shows the mechanism working. They are illustrative, not a claim about
 * any specific account.
 * ------------------------------------------------------------------ */

const OPPORTUNITIES = [
  {
    number: '01',
    title: 'Refresh “best affiliate SEO tools”',
    detail: 'High intent · 4 gaps · 12 min',
    category: 'Search intent',
  },
  {
    number: '02',
    title: 'Add sources to comparison page',
    detail: 'AI visibility · 3 citation gaps · 8 min',
    category: 'Evidence review',
  },
  {
    number: '03',
    title: 'Repair orphan cluster “SEO audit”',
    detail: 'Linking · 17 pages · 15 min',
    category: 'Internal links',
  },
];

function OpportunityDossier() {
  const listRef = useRef<HTMLOListElement>(null);
  const { scrollYProgress } = useScroll({ target: listRef, offset: ['start 0.82', 'end 0.55'] });
  const reduced = useHydrationSafeReducedMotion();

  return (
    <section id="opportunity" className="scroll-mt-20 px-5 pb-20 pt-14 shadow-[0_-18px_55px_rgba(26,30,24,.06)] sm:px-8 lg:px-12 lg:pb-28 lg:pt-20" style={{ background: SHEET }}>
      <div className="mx-auto max-w-[1260px]">
        <Reveal>
          <SectionHeading
            title="Today’s findings, already ranked"
            action={
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 border-b pb-1 font-mono text-[12px] uppercase tracking-[0.14em]"
                style={{ color: STAMP, borderColor: STAMP }}
              >
                Open the queue <ArrowUpRight className="size-4" aria-hidden />
              </Link>
            }
          />
        </Reveal>

        <Reveal delay={0.08}>
          <p className="mt-5 max-w-[64ch] text-[17px] leading-[1.7]" style={{ color: INK_SOFT }}>
            Every signal your site produces is weighed against the same three questions — how much is it
            worth, how confident are we, and what will it cost you. What survives arrives here, in
            order, with the reasoning attached.
          </p>
        </Reveal>

        <ol ref={listRef} className="mt-12 border-t" style={{ borderColor: INK }}>
          {OPPORTUNITIES.map((row, i) => (
            <LedgerRow key={row.number} row={row} scrollYProgress={scrollYProgress} index={i} reduced={reduced} />
          ))}
        </ol>
      </div>
    </section>
  );
}

function LedgerRow({
  row,
  scrollYProgress,
  index,
  reduced,
}: {
  row: { number: string; title: string; detail: string; category: string };
  scrollYProgress: MotionValue<number>;
  index: number;
  reduced: boolean;
}) {
  /* Resting state is FULLY VISIBLE. Scroll drives elevation, never
     existence: a row that renders at 0.35 because the reveal has not fired
     yet is a row the reader cannot read, and no amount of polish later in the
     scroll compensates for the first impression. */
  const start = 0.08 + index * 0.12;
  const end = start + 0.3;
  const y = useTransform(scrollYProgress, [start, end], [10, 0]);
  const railWidth = useTransform(scrollYProgress, [start, end], ['0%', '100%']);

  return (
    <motion.li
      className="row-live grid items-baseline gap-x-6 gap-y-2 border-b py-7 sm:grid-cols-[4.5rem_1fr_auto] sm:py-9"
      style={{ borderColor: RULE, y: reduced ? 0 : y }}
    >
      <p className="font-mono text-[12px] font-semibold tabular-nums tracking-[0.1em]" style={{ color: ASSAY }}>
        {row.number}
      </p>

      <div className="min-w-0">
        <h3 className="font-display text-[clamp(1.15rem,2vw,1.6rem)] font-semibold leading-[1.15] tracking-[-0.015em] text-balance" style={{ color: INK }}>
          {row.title}
        </h3>
        <p className="mt-2 font-mono text-[12px] uppercase tracking-[0.1em]" style={{ color: MUTED }}>
          {row.detail}
        </p>
        {/* The ruling rail: fills as the row is weighed. */}
        <div className="mt-4 h-px w-full max-w-[320px]" style={{ background: RULE }}>
          <motion.div className="h-full origin-left" style={{ background: STAMP, width: reduced ? '100%' : railWidth }} />
        </div>
      </div>

      <span className="font-mono text-[11px] uppercase tracking-[0.14em] sm:text-right" style={{ color: MUTED }}>
        {row.category}
      </span>
    </motion.li>
  );
}

/* ------------------------------------------------------------------ *
 * Capabilities — four phases of the loop, as tilt cards.
 * ------------------------------------------------------------------ */

const CAPABILITIES = [
  {
    phase: 'Discover',
    title: 'Keywords with proof behind them',
    description:
      'Search demand, SERP patterns, competitor gaps and Search Console data — ranked by impact before a draft is written',
    featured: true,
  },
  {
    phase: 'Create',
    title: 'Briefs that become ready-to-publish drafts',
    description:
      'Structure, entities, sources and internal links are planned first; AI writing follows the brief, not a blank prompt',
    featured: false,
  },
  {
    phase: 'Optimize',
    title: 'SEO and GEO in one editor',
    description:
      'Content score, schema, meta tags and AI-citation readiness are checked before publish — not after',
    featured: false,
  },
  {
    phase: 'Earn',
    title: 'Organic traffic that pays',
    description:
      'Embed your affiliate links in AI drafts, track organic traffic and search rankings, and see which pages earn — decay detection shows which ones deserve a refresh',
    featured: true,
  },
];

function TiltCard({
  children,
  className,
  reduced,
}: {
  children: React.ReactNode;
  className?: string;
  reduced?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);

  const handleMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || reduced) return;
    const rect = el.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    el.style.setProperty('--tilt-x', `${(0.5 - py) * 5}deg`);
    el.style.setProperty('--tilt-y', `${(px - 0.5) * 5}deg`);
    el.style.setProperty('--glare-x', `${px * 100}%`);
    el.style.setProperty('--glare-y', `${py * 100}%`);
  };

  const reset = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--tilt-x', '0deg');
    el.style.setProperty('--tilt-y', '0deg');
  };

  return (
    <div
      ref={ref}
      onPointerMove={handleMove}
      onPointerLeave={reset}
      className={`${styles.tilt} ${className ?? ''}`}
    >
      <div className={styles.tiltInner}>{children}</div>
    </div>
  );
}

function CapabilitiesSection() {
  const reduced = useHydrationSafeReducedMotion();

  return (
    <section id="capabilities" className="scroll-mt-20 px-5 py-20 sm:px-8 lg:px-12 lg:py-28" style={{ background: SHEET }}>
      <div className="mx-auto max-w-[1260px]">
        <Reveal>
          <SectionHeading
            title="One loop, four phases, no handoffs"
            action={
              <Link
                href="/features"
                className="inline-flex items-center gap-2 border-b pb-1 font-mono text-[12px] uppercase tracking-[0.14em]"
                style={{ color: STAMP, borderColor: STAMP }}
              >
                All features <ArrowUpRight className="size-4" aria-hidden />
              </Link>
            }
          />
        </Reveal>

        <div className="mt-12 grid gap-4 md:grid-cols-2">
          {CAPABILITIES.map((c, i) => (
            <Reveal key={c.title} delay={i * 0.06} as="article">
              <TiltCard reduced={reduced} className="h-full border border-[#E2E3DE] bg-[#FFFFFF] p-7 shadow-[0_18px_44px_-34px_rgba(26,30,24,.5)]">
                <p className="font-mono text-[11px] uppercase tracking-[0.16em]" style={{ color: c.featured ? STAMP : MUTED }}>
                  {c.phase}
                </p>
                <h3 className="mt-4 font-display text-[clamp(1.25rem,2vw,1.6rem)] font-semibold leading-[1.15] tracking-[-0.018em] text-balance" style={{ color: INK }}>
                  {c.title}
                </h3>
                <p className="mt-3 max-w-[46ch] text-[15px] leading-[1.7]" style={{ color: INK_SOFT }}>
                  {c.description}
                </p>
              </TiltCard>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ *
 * Outcomes — three ways the loop pays for itself.
 * ------------------------------------------------------------------ */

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

function GrowthOutcomesSection() {
  return (
    <section id="growth-outcomes" className="scroll-mt-20 px-5 py-20 sm:px-8 lg:px-12 lg:py-28" style={{ background: SHEET }}>
      <div className="mx-auto max-w-[1260px]">
        <Reveal>
          <SectionHeading title="What the loop is actually for" />
        </Reveal>

        <div className="mt-12 grid gap-px" style={{ background: RULE, border: `1px solid ${RULE}` }}>
          {OUTCOMES.map((o, i) => (
            <Reveal key={o.title} delay={i * 0.06} as="article">
              <div className="grid gap-4 p-7 transition-colors duration-300 hover:bg-[#F7F7F4] sm:grid-cols-[13rem_1fr_auto] sm:items-start sm:gap-8" style={{ background: SHEET }}>
                <p className="font-mono text-[11px] uppercase tracking-[0.16em]" style={{ color: ASSAY }}>
                  {o.kicker}
                </p>
                <div>
                  <h3 className="font-display text-[clamp(1.2rem,2vw,1.55rem)] font-semibold leading-[1.15] tracking-[-0.018em] text-balance" style={{ color: INK }}>
                    {o.title}
                  </h3>
                  <p className="mt-3 max-w-[62ch] text-[15px] leading-[1.7]" style={{ color: INK_SOFT }}>
                    {o.body}
                  </p>
                </div>
                <Link
                  href={o.href}
                  className="inline-flex shrink-0 items-center gap-1.5 self-start border-b pb-0.5 font-mono text-[12px] uppercase tracking-[0.12em]"
                  style={{ color: STAMP, borderColor: STAMP }}
                >
                  {o.cta} <ArrowUpRight className="size-3.5" aria-hidden />
                </Link>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ *
 * Workflow — the four stages on one scroll-driven ring.
 *
 * This is the one inverted section on the page: the ink sheet. Everything
 * around it is bone, so the passage reads as the office's single loud
 * surface — the place where the loop is actually running.
 * ------------------------------------------------------------------ */

const WORKFLOW = [
  {
    number: '01',
    phase: 'Research',
    title: 'Find the opportunity',
    description: 'Demand, competitor gaps, technical issues and AI-visibility signals arrive as one prioritized queue.',
  },
  {
    number: '02',
    phase: 'Prepare',
    title: 'Build the page',
    description: 'Research becomes a brief; the brief becomes a reviewable draft with sources and links.',
  },
  {
    number: '03',
    phase: 'Review & publish',
    title: 'Ship with confidence',
    description: 'SEO checks, previews and human approval come before anything goes live.',
  },
  {
    number: '04',
    phase: 'Measure',
    title: 'Learn from results',
    description: 'Rankings, traffic, decay and revenue decide what gets refreshed next.',
  },
];

/* Step centres along the track as fractions of its progress. Each step rises
   quickly into the front plane and falls away slowly, so the ring has a
   decisive leader at every scroll position instead of the dead zone a
   symmetric cross-fade would leave between two steps. */
const STEP_CENTRES = [0.06, 0.3, 0.56, 0.82];

const FOCUS_HALF_WIDTH = 0.085;

function stepFocus(index: number): { enter: number; peakIn: number; peakOut: number; leave: number } {
  const centre = STEP_CENTRES[index];
  return {
    enter: centre - FOCUS_HALF_WIDTH - 0.1,
    peakIn: centre - FOCUS_HALF_WIDTH,
    peakOut: centre + FOCUS_HALF_WIDTH,
    leave: centre + FOCUS_HALF_WIDTH + 0.12,
  };
}

function WorkflowSection() {
  const reduced = useHydrationSafeReducedMotion();
  const trackRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: trackRef, offset: ['start start', 'end end'] });
  const smooth = useSpring(scrollYProgress, { stiffness: 80, damping: 24, restDelta: 0.0005 });

  /* Reduced motion: the ring does not turn, so the stage falls back to a
     plain static grid with each card in normal flow. */
  const stageClass = reduced
    ? 'static grid min-h-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4'
    : styles.ringStage;

  return (
    <section id="workflow" className={`scroll-mt-20 ${styles.workflowSection} relative overflow-hidden`} style={{ background: INK, color: SHEET }}>
      {/* The assay edge: a pale amber rule along the seam of the ink sheet. */}
      <div className="absolute inset-x-0 top-0 h-px" style={{ background: `${ASSAY_RING}55` }} />

      <div className="mx-auto max-w-[1260px] px-5 py-20 sm:px-8 lg:px-12 lg:py-28">
        <Reveal>
          <h2 className="max-w-[20ch] font-display text-[clamp(1.9rem,3.6vw,3rem)] font-semibold leading-[1.02] tracking-[-0.025em] text-balance" style={{ color: SHEET }}>
            From raw signal to verified revenue
          </h2>
          <p className="mt-5 max-w-[60ch] text-[16px] leading-[1.75]" style={{ color: `${SHEET}B8` }}>
            Four stages, one continuous track. The system does not hand you a report and walk away —
            each stage feeds the next, and the last one changes what the first one recommends.
          </p>
        </Reveal>

        <div ref={trackRef} className={reduced ? '' : 'relative'}>
          <div className={`mt-14 ${stageClass}`}>
            {WORKFLOW.map((step, index) => (
              <WorkflowStep key={step.number} step={step} index={index} progress={smooth} reduced={reduced} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* The rail that turns with the track: ticks at each stage boundary and a
   progress thread running through them. */
function RingRail({ progress }: { progress: MotionValue<number> }) {
  const rotate = useTransform(progress, [0, 1], [0, 360]);
  const threadWidth = useTransform(progress, [0, 1], ['0%', '100%']);

  return (
    <div className="mt-12 h-px w-full" style={{ background: `${SHEET}22` }} aria-hidden>
      <motion.div className="h-full origin-left" style={{ background: ASSAY_PALE, width: threadWidth }} />
      <motion.div
        className="pointer-events-none absolute inset-0"
        style={{ rotate, opacity: 0 }}
      />
      {WORKFLOW.map((s, i) => (
        <RailTick key={s.number} label={s.phase} index={i} progress={progress} />
      ))}
    </div>
  );
}

function RailTick({
  label,
  index,
  progress,
}: {
  label: string;
  index: number;
  progress: MotionValue<number>;
}) {
  const centre = STEP_CENTRES[index];
  const active = useTransform(progress, (v: number) => (Math.abs(v - centre) < FOCUS_HALF_WIDTH ? 1 : 0.28));

  return (
    <motion.div
      className="absolute -top-3 -translate-x-1/2 font-mono text-[10px] uppercase tracking-[0.16em]"
      style={{ left: `${centre * 100}%`, color: ASSAY_PALE, opacity: active }}
    >
      {label}
    </motion.div>
  );
}

function WorkflowStep({
  step,
  index,
  progress,
  reduced,
}: {
  step: { number: string; phase: string; title: string; description: string };
  index: number;
  progress: MotionValue<number>;
  reduced: boolean;
}) {
  /* All four cards stay at full opacity for the whole track. The ring is a
     cylinder: you see every card on it at once, at different depths. Making
     them take turns being visible would both blank the section on arrival and
     destroy the thing the ring is drawing. Depth carries the motion instead. */
  const { enter, peakIn, peakOut, leave } = stepFocus(index);
  const scale = useTransform(progress, [enter, peakIn, peakOut, leave], [0.86, 1, 1, 0.86]);
  const z = useTransform(progress, [enter, peakIn, peakOut, leave], [-360, 0, 0, -360]);
  const y = useTransform(progress, [enter, peakIn, peakOut, leave], [22, 0, 0, -22]);
  const dim = useTransform(progress, [enter, peakIn, peakOut, leave], [0.55, 1, 1, 0.55]);

  return (
    <motion.article
      className={`${styles.ringCard} ${reduced ? 'static max-w-none' : ''}`}
      style={
        reduced
          ? { position: 'relative', inset: 'auto', margin: 0, maxWidth: 'none' }
          : { scale, z, y, opacity: dim }
      }
      aria-hidden={reduced ? undefined : undefined}
    >
      <span className={styles.ringEdge} aria-hidden />
      <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em]" style={{ color: ASSAY_PALE }}>
        {step.number} · {step.phase}
      </p>
      <h3 className="mt-4 font-display text-[clamp(1.35rem,2.4vw,2rem)] font-semibold leading-[1.08] tracking-[-0.022em] text-balance" style={{ color: SHEET }}>
        {step.title}
      </h3>
      <p className="mt-4 max-w-[46ch] text-[15px] leading-[1.7]" style={{ color: `${SHEET}A8` }}>
        {step.description}
      </p>
    </motion.article>
  );
}

/* ------------------------------------------------------------------ *
 * One platform — the patchwork, and what replaces it.
 * ------------------------------------------------------------------ */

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

function OnePlatformSection() {
  return (
    <section id="why-one" className="scroll-mt-20 border-b px-5 py-20 sm:px-8 lg:px-12 lg:py-28" style={{ background: SHEET, borderColor: RULE }}>
      <div className="mx-auto max-w-[1260px]">
        <Reveal>
          <SectionHeading title="Stop stitching five tools together" />
        </Reveal>

        <div className="mt-12 grid gap-8 lg:grid-cols-2 lg:gap-12">
          <Reveal>
            <div className="border border-dashed p-7" style={{ borderColor: RULE, background: SHEET_2 }}>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em]" style={{ color: MUTED }}>
                The patchwork
              </p>
              <ul className="mt-5 space-y-3">
                {PATCHWORK.map((item) => (
                  <li key={item} className="flex items-start gap-3 text-[15px] leading-[1.6]" style={{ color: MUTED }}>
                    <span className="mt-2 size-1 shrink-0" style={{ background: RULE }} aria-hidden />
                    <span className="line-through decoration-[#A3362A]/60">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>

          <Reveal delay={0.1}>
            <div className="border p-7" style={{ borderColor: STAMP, background: SHEET }}>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em]" style={{ color: STAMP }}>
                The assay office
              </p>
              <ul className="mt-5 space-y-3">
                {UNIFIED.map((item) => (
                  <li key={item} className="flex items-start gap-3 text-[15px] leading-[1.6]" style={{ color: INK_SOFT }}>
                    <Check className="mt-0.5 size-4 shrink-0" style={{ color: STAMP }} aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <Button asChild className={`${styles.ctaPrimarySolid} mt-7`}>
                <Link href="/signup">Start the loop</Link>
              </Button>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ *
 * Free tools — the public instruments.
 * ------------------------------------------------------------------ */

function FreeToolsSection({ tools }: { tools: { slug: string; title: string; description: string; href: string }[] }) {
  return (
    <section id="free-tools" className="scroll-mt-20 px-5 py-20 sm:px-8 lg:px-12 lg:py-28" style={{ background: SHEET }}>
      <div className="mx-auto max-w-[1260px]">
        <Reveal>
          <SectionHeading
            title="Instruments you can use before you sign up"
            action={
              <Link
                href="/free-tools"
                className="inline-flex items-center gap-2 border-b pb-1 font-mono text-[12px] uppercase tracking-[0.14em]"
                style={{ color: STAMP, borderColor: STAMP }}
              >
                Browse all <ArrowUpRight className="size-4" aria-hidden />
              </Link>
            }
          />
        </Reveal>

        <ul className="mt-12 grid gap-px sm:grid-cols-2 lg:grid-cols-3" style={{ background: RULE, border: `1px solid ${RULE}` }}>
          {tools.map((tool, i) => (
            <Reveal key={tool.slug} delay={i * 0.04} as="li" className="" y={16}>
              <Link
                href={tool.href}
                className="arrow-commit group flex h-full flex-col p-6 transition-colors duration-300 hover:bg-[#F7F7F4]"
                style={{ background: SHEET }}
              >
                <span className="font-mono text-[11px] tabular-nums tracking-[0.12em]" style={{ color: ASSAY }}>
                  {String(i + 1).padStart(2, '0')}
                </span>
                <h3 className="mt-3 font-display text-[1.15rem] font-semibold leading-[1.2] tracking-[-0.015em]" style={{ color: INK }}>
                  {tool.title}
                </h3>
                <p className="mt-2.5 flex-1 text-[14px] leading-[1.65]" style={{ color: INK_SOFT }}>
                  {tool.description}
                </p>
                <span className="mt-4 inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em]" style={{ color: STAMP }}>
                  Run it
                  <ArrowUpRight className="size-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
                </span>
              </Link>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ *
 * Product preview — the queue, mid-flight.
 *
 * Illustrative figures, authored to show the shape of a real session.
 * ------------------------------------------------------------------ */

const PREVIEW_BARS = [
  { label: 'Refresh "best SEO tools"', percent: 78 },
  { label: 'Add sources to comparison', percent: 64 },
  { label: 'Repair orphan cluster', percent: 88 },
  { label: 'New brief: GEO audit', percent: 52 },
  { label: 'Update pricing page', percent: 71 },
];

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
    [0.1 + index * 0.08, 0.32 + index * 0.08],
    ['0%', `${percent}%`],
  );

  return (
    <li className="row-live flex items-center gap-4 border-b py-3" style={{ borderColor: RULE }}>
      <span className="w-6 shrink-0 font-mono text-[11px] tabular-nums" style={{ color: ASSAY }}>
        {String(index + 1).padStart(2, '0')}
      </span>
      <span className="min-w-0 flex-1 truncate text-[14px]" style={{ color: INK_SOFT }}>
        {label}
      </span>
      <span className="h-1.5 w-24 shrink-0 sm:w-40" style={{ background: SHEET_2 }}>
        <motion.div className="h-full" style={{ width: reduced ? `${percent}%` : width, background: STAMP }} />
      </span>
    </li>
  );
}

function ProductPreview({ reduced }: { reduced: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.85', 'end 0.4'] });
  const smooth = useSpring(scrollYProgress, { stiffness: 90, damping: 28, restDelta: 0.0005 });

  return (
    <section className="px-5 py-16 sm:px-8 lg:px-12 lg:py-24" style={{ background: SHEET }} aria-label="Product preview">
      <div className="mx-auto max-w-[1260px]">
        <Reveal>
          <div
            ref={ref}
            className="relative mx-auto max-w-[760px] overflow-hidden border"
            style={{ borderColor: RULE, background: SHEET, boxShadow: '0 40px 80px -46px rgba(26,30,24,.45)' }}
          >
            {/* The window bar: three rules and a title. Instrument, not
                illustration — nothing here pretends to be a screenshot. */}
            <div className="flex items-center gap-3 border-b px-5 py-3" style={{ borderColor: RULE, background: SHEET_2 }}>
              <span className="flex gap-1.5" aria-hidden>
                <span className="size-2" style={{ background: RULE }} />
                <span className="size-2" style={{ background: RULE }} />
                <span className="size-2" style={{ background: RULE }} />
              </span>
              <span className="font-mono text-[11px] uppercase tracking-[0.14em]" style={{ color: MUTED }}>
                Growth command · today
              </span>
            </div>

            <div className="p-6 sm:p-8">
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  { label: 'Verified revenue · 30d', value: '$4,180' },
                  { label: 'Open opportunities', value: '12' },
                  { label: 'Pages needing review', value: '4' },
                ].map((m) => (
                  <div key={m.label} className="border-t pt-3" style={{ borderColor: INK }}>
                    <p className="font-mono text-[1.4rem] font-semibold leading-none tabular-nums" style={{ color: /revenue/i.test(m.label) ? ASSAY : INK }}>
                      {m.value}
                    </p>
                    <p className="mt-2 font-mono text-[10px] uppercase leading-[1.5] tracking-[0.1em]" style={{ color: MUTED }}>
                      {m.label}
                    </p>
                  </div>
                ))}
              </div>

              <p className="mt-8 font-mono text-[11px] uppercase tracking-[0.16em]" style={{ color: MUTED }}>
                Decision queue
              </p>
              <ul className="mt-2">
                {PREVIEW_BARS.map((b, i) => (
                  <PreviewBar key={b.label} label={b.label} percent={b.percent} index={i} progress={smooth} reduced={reduced} />
                ))}
              </ul>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function ToolRow({ tool, index, progress }: { tool: { slug: string; title: string; href: string }; index: number; progress: MotionValue<number> }) {
  return (
    <motion.a
      href={tool.href}
      className="arrow-commit group flex items-center justify-between gap-4 border-b py-4"
      style={{ borderColor: RULE, opacity: useTransform(progress, [0, 0.3 + index * 0.1], [0.3, 1]) }}
    >
      <span className="font-mono text-[12px] uppercase tracking-[0.12em]" style={{ color: INK_SOFT }}>
        {tool.title}
      </span>
      <ArrowUpRight className="size-4 shrink-0 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" style={{ color: STAMP }} aria-hidden />
    </motion.a>
  );
}

/* ------------------------------------------------------------------ *
 * Pricing — the featured tier is the page's one ink sheet.
 * ------------------------------------------------------------------ */

type Plan = {
  id: string;
  name: string;
  priceMonthly: number;
  description: string;
  maxSites: number | null;
  creditsPerMonth: number;
  autoPublish: boolean;
};

function PricingSection({ plans }: { plans: Plan[] }) {
  return (
    <section id="pricing" className="scroll-mt-20 px-5 py-20 sm:px-8 lg:px-12 lg:py-28" style={{ background: SHEET }}>
      <div className="mx-auto max-w-[1260px]">
        <Reveal>
          <SectionHeading title="Priced on volume, not on features" center />
        </Reveal>

        <div className="mt-12 grid gap-5 lg:grid-cols-4">
          {plans.map((plan, i) => {
            const featured = plan.id === 'pro';
            const planFeatures = [
              `${plan.creditsPerMonth.toLocaleString('en-US')} AI credits / month`,
              plan.maxSites === null ? 'Unlimited sites' : `${plan.maxSites} site${plan.maxSites === 1 ? '' : 's'}`,
              plan.autoPublish ? 'Autopilot WordPress publishing' : 'Manual publish with approval',
              'All 49 free SEO & GEO tools',
            ];
            return (
              <Reveal key={plan.id} delay={i * 0.06} as="article" y={18}>
                <div
                  className={`${styles.plan} ${featured ? styles.planFeatured : ''} h-full`}
                  style={featured ? undefined : { borderTopColor: ASSAY_RING }}
                >
                  {featured && (
                    <span className="absolute right-5 top-5 font-mono text-[10px] uppercase tracking-[0.18em]" style={{ color: ASSAY_PALE }}>
                      Most popular
                    </span>
                  )}
                  <h3 className="font-mono text-[12px] uppercase tracking-[0.16em]" style={{ color: featured ? ASSAY_PALE : STAMP }}>
                    {plan.name}
                  </h3>
                  <p className="mt-4 font-mono text-[2.6rem] font-semibold leading-none tabular-nums" style={{ color: featured ? SHEET : INK }}>
                    ${plan.priceMonthly}
                    <span className="ml-1 text-sm font-normal" style={{ color: featured ? `${SHEET}A0` : MUTED }}>
                      /mo
                    </span>
                  </p>
                  <p className="mt-4 text-[14px] leading-[1.65]" style={{ color: featured ? `${SHEET}B0` : INK_SOFT }}>
                    {plan.description}
                  </p>

                  <ul className="mt-6 flex-1 space-y-3 border-t pt-5" style={{ borderColor: featured ? `${SHEET}26` : RULE }}>
                    {planFeatures.map((f) => (
                      <li key={f} className="flex items-start gap-2.5 text-[13.5px] leading-[1.55]" style={{ color: featured ? `${SHEET}C4` : INK_SOFT }}>
                        <Check className="mt-0.5 size-4 shrink-0" style={{ color: featured ? ASSAY_PALE : STAMP }} aria-hidden />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>

                  <Button
                    asChild
                    className={featured ? styles.ctaGhostSolid : styles.ctaPrimarySolid}
                    style={featured ? undefined : undefined}
                  >
                    <Link href="/signup">{plan.priceMonthly === 0 ? 'Start free' : `Choose ${plan.name}`}</Link>
                  </Button>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ *
 * FAQ — doubled as on-page FAQPage structured data (JSON-LD below).
 * ------------------------------------------------------------------ */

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

function FaqSection() {
  return (
    <section id="faq" className="scroll-mt-20 px-5 py-20 sm:px-8 lg:px-12 lg:py-28" style={{ background: SHEET }}>
      <div className="mx-auto max-w-[1260px]">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,22rem)_1fr] lg:gap-16">
          <Reveal>
            <div>
              <h2 className="font-display text-[clamp(1.75rem,3vw,2.5rem)] font-semibold leading-[1.05] tracking-[-0.025em] text-balance" style={{ color: INK }}>
                Questions a publisher should ask
              </h2>
              <p className="mt-4 text-[15px] leading-[1.7]" style={{ color: INK_SOFT }}>
                If something here is not answered, ask us directly — we answer the ones we cannot yet
                prove.
              </p>
              <Link
                href="/contact"
                className="mt-6 inline-flex items-center gap-2 border-b pb-1 font-mono text-[12px] uppercase tracking-[0.14em]"
                style={{ color: STAMP, borderColor: STAMP }}
              >
                Ask a question <ArrowUpRight className="size-4" aria-hidden />
              </Link>
            </div>
          </Reveal>

          <Reveal delay={0.08}>
            <dl className="border-t" style={{ borderColor: INK }}>
              {FAQS.map((f) => (
                <div key={f.q} className="border-b py-6" style={{ borderColor: RULE }}>
                  <dt className="font-display text-[1.05rem] font-semibold leading-[1.3] tracking-[-0.012em]" style={{ color: INK }}>
                    {f.q}
                  </dt>
                  <dd className="mt-2.5 max-w-[68ch] text-[14.5px] leading-[1.75]" style={{ color: INK_SOFT }}>
                    {f.a}
                  </dd>
                </div>
              ))}
            </dl>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ *
 * Closing CTA — the last thing on the page, and the only place a
 * second solid stamp-ink button may appear.
 * ------------------------------------------------------------------ */
function ClosingCTA() {
  return (
    <section className="relative overflow-hidden border-y px-5 py-20 sm:px-8 lg:px-12 lg:py-28" style={{ background: SHEET, borderColor: RULE }}>
      <div className={`pointer-events-none absolute inset-0 ${styles.closeGlow}`} aria-hidden />
      <div className={`pointer-events-none absolute inset-0 ${styles.closeGrain}`} aria-hidden />

      <div className="relative mx-auto max-w-[760px] text-center">
        <Reveal>
          <h2 className="font-display text-[clamp(2rem,4.2vw,3.4rem)] font-semibold leading-[1.0] tracking-[-0.03em] text-balance" style={{ color: INK }}>
            Start the loop on your own data
          </h2>
          <p className="mx-auto mt-5 max-w-[58ch] text-[17px] leading-[1.7]" style={{ color: INK_SOFT }}>
            Connect one site and BlogPilot starts weighing your real search demand, competitor gaps and
            revenue — then tells you what to publish first. No credit card to begin.
          </p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <Button asChild size="lg" className={styles.ctaPrimary}>
              <Link href="/signup">Start free</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className={styles.ctaGhost}>
              <Link href="/free-tools">Try the free tools first</Link>
            </Button>
          </div>
          <p className="mt-7 font-mono text-[11px] uppercase tracking-[0.14em]" style={{ color: MUTED }}>
            10 AI credits · 1 site · 49 free tools
          </p>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ *
 * Footer
 * ------------------------------------------------------------------ */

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
      { label: 'Cookie policy', href: '/cookies' },
    ],
  },
];

function LandingFooter({ year }: { year: number }) {
  return (
    <footer className="border-t px-5 pb-8 pt-12 sm:px-8 lg:px-12" style={{ background: SHEET, borderColor: RULE }}>
      <div className="mx-auto max-w-[1260px]">
        <div className="grid gap-10 md:grid-cols-[minmax(0,20rem)_1fr]">
          <div>
            <Link href="/" aria-label="BlogPilot home" className="font-display text-[1.5rem] font-semibold tracking-[-0.03em]" style={{ color: INK }}>
              BlogPilot<span style={{ color: ASSAY }}>.</span>
            </Link>
            <p className="mt-3 max-w-[38ch] text-[13.5px] leading-[1.7]" style={{ color: INK_SOFT }}>
              An AI SEO and revenue growth engine for publishers who want compounding organic traffic,
              not more content.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
            {FOOTER_GROUPS.map((g) => (
              <div key={g.title}>
                <p className="font-mono text-[11px] uppercase tracking-[0.16em]" style={{ color: MUTED }}>
                  {g.title}
                </p>
                <ul className="mt-4 space-y-2.5">
                  {g.links.map((l) => (
                    <li key={l.href + l.label}>
                      <Link
                        href={l.href}
                        className="text-[14px] underline-offset-4 transition-colors hover:text-[#1D4B37]"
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

        {/* The certificate rule: this is the one place on the page a double
            rule is correct, because something official is being declared. */}
        <div className="mt-12 border-t pt-6" style={{ borderColor: RULE }}>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="font-mono text-[11px] uppercase tracking-[0.14em]" style={{ color: MUTED }}>
              © {year} BlogPilot. All rights reserved.
            </p>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em]" style={{ color: MUTED }}>
              Built for publishers who read their own numbers
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}/* ------------------------------------------------------------------ *
 * Page root
 * ------------------------------------------------------------------ */

export function LandingArtistic({
  tools,
  plans,
  year: initialYear,
  toolCount,
}: {
  tools: { slug: string; title: string; description: string; href: string }[];
  plans: Plan[];
  year: number;
  toolCount: number;
}) {
  const reduced = useHydrationSafeReducedMotion();

  /* The year crosses over while the tab is open. `useCurrentYear` is the
     project's hydration-safe hook for exactly this (RULE 7): it renders the
     server-resolved value on first paint and reconciles to the live clock
     after hydration through useSyncExternalStore, with no effect-driven
     setState cascade and no hydration mismatch. */
  const year = useCurrentYear(initialYear);

  return (
    <MotionConfig reducedMotion="user">
      <SmoothScrollProvider enabled={!reduced}>
        <div
          className="min-h-screen overflow-x-clip font-sans antialiased"
          style={{ background: GROUND, color: INK }}
        >
          {/* JSON-LD is a data block: React never executes it and never warns.
              It is the only <script> permitted in JSX in this project. */}
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_JSONLD) }}
          />

          <HeroSection />
          <TrustBand toolCount={toolCount} />
          <OpportunityDossier />
          <CapabilitiesSection />
          <GrowthOutcomesSection />
          <WorkflowSection />
          <OnePlatformSection />
          <FreeToolsSection tools={tools} />
          <ProductPreview reduced={reduced} />
          <PricingSection plans={plans} />
          <FaqSection />
          <ClosingCTA />
          <LandingFooter year={year} />
          <GrowthThread />
          <CursorField />
          <div className={styles.grainOverlay} aria-hidden />
        </div>
      </SmoothScrollProvider>
    </MotionConfig>
  );
}