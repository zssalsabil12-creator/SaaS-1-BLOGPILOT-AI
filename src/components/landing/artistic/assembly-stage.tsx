'use client';

/**
 * THE ASSEMBLY — a patent drawing of the growth mechanism, in real 3D.
 *
 * ── Why this is DOM and not a WebGL canvas ─────────────────────────────────
 * A drawing is line art: type and hairlines that have to stay crisp at any
 * device pixel ratio, stay selectable, stay in the accessibility tree, and
 * stay readable to a crawler. A canvas rasterises all of that and buys
 * nothing here. CSS 3D (perspective + preserve-3d) gives genuine z-depth on
 * real elements, which is sharper and considerably cheaper than a second GPU
 * context on a page that already runs Lenis, GSAP and framer.
 *
 * ── Why the scroll drives an explode and not a spin ───────────────────────
 * Assembled and exploded are two states of ONE figure, and the difference
 * between them is what a drawing is for. So the hero opens ASSEMBLED — which
 * is why it reads as a finished mechanism the instant it appears — and the
 * scroll pulls it apart along its own axis, the way an exploded view on a
 * plate does.
 *
 * ── The correctness rules this file obeys ─────────────────────────────────
 * 1. Nothing is ever hidden waiting on an animation. Every plate renders in
 *    its final visible state; the transform only moves it.
 * 2. Reduced motion renders the ASSEMBLED figure, statically. Not a degraded
 *    version — the complete figure, without the travel.
 * 3. One scroll source. `progress` is a MotionValue read by framer's style
 *    writer, so scroll never triggers a React render.
 */

import { motion, useScroll, useSpring, useTransform, useMotionTemplate } from 'framer-motion';
import type { MotionValue } from 'framer-motion';
import { useRef } from 'react';
import { useHydrationSafeReducedMotion } from '@/hooks/use-hydration-safe-reduced-motion';

/* ── The figure ──────────────────────────────────────────────────────────
   Five plates in the order the loop actually runs. `ink` decides whether a
   plate is a solid or a void: they alternate so the assembly has a rhythm and
   the eye can find its depth, and exactly ONE plate is amber — the money
   stage, because in this product amber never means anything else. */
type Plate = {
  numeral: string;
  stage: string;
  label: string;
  detail: string;
  ink: 'solid' | 'void' | 'amber';
};

const PLATES: Plate[] = [
  { numeral: '01', stage: 'Discover', label: 'Signals arrive', detail: 'Demand · gaps · citations', ink: 'void' },
  { numeral: '02', stage: 'Assay', label: 'Weighed for worth', detail: 'Impact · confidence · effort', ink: 'solid' },
  { numeral: '03', stage: 'Draft', label: 'Brief becomes draft', detail: 'Reviewable, sourced, linked', ink: 'void' },
  { numeral: '04', stage: 'Publish', label: 'Checks before ship', detail: 'SEO · GEO · human approval', ink: 'solid' },
  { numeral: '05', stage: 'Earn', label: 'Revenue, then learn', detail: 'Attribution · decay · refresh', ink: 'amber' },
];

/* Exploded offsets, per plate. Deliberately uneven: a symmetric fan reads as
   a loading animation, an uneven one reads as an exploded assembly, because
   that is what the eye expects when a mechanism is taken apart. */
const EXPLODE_X = [0, -78, 26, -46, 62];
const EXPLODE_Y = [-184, -78, 18, 128, 238];
const EXPLODE_Z = [190, 96, 24, -44, -118];
const EXPLODE_R = [-26, -13, 3, 15, 27];

/* Assembled: a shallow Z staircase, so even closed the figure has depth.
   Y spacing (~92px on screen after the world tilt) must clear the card
   height (~94px): at the old 46px pitch every plate buried the one above
   it, hiding the label and detail lines entirely. */
const SET_X = [0, -14, 4, -10, 12];
const SET_Y = [-180, -90, 0, 90, 180];
const SET_Z = [54, 22, 0, -22, -54];
const SET_R = [-11, -5, 0, 5, 11];

const INK = {
  solid: { bg: '#1D4B37', fg: '#FFFFFF', line: '#1D4B37', meta: 'rgba(255,255,255,0.68)' },
  void: { bg: '#FFFFFF', fg: '#111614', line: '#1D4B37', meta: '#666B66' },
  amber: { bg: '#8F5A14', fg: '#FFFFFF', line: '#8F5A14', meta: 'rgba(255,255,255,0.72)' },
} as const;

const easeOutCubic = (v: number) => 1 - Math.pow(1 - v, 3);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function Plate3D({
  plate,
  index,
  progress,
  compact,
}: {
  plate: Plate;
  index: number;
  progress: MotionValue<number>;
  compact: boolean;
}) {
  const reduced = useHydrationSafeReducedMotion();

  /* Each plate travels on its own staggered window, so the figure comes apart
     in sequence rather than all at once — the eye can follow one plate at a
     time instead of losing the whole shape. */
  const start = 0.06 + index * 0.09;
  const end = start + 0.34;

  const k = useTransform(progress, [start, end], [0, 1]);
  const eased = useTransform(k, easeOutCubic);

  /* On a narrow viewport the travel is halved: the figure has to stay inside
     the frame, and a clipped assembly reads as a rendering bug. */
  const damp = compact ? 0.45 : 1;

  const x = useTransform(eased, (v) => lerp(SET_X[index], SET_X[index] + (EXPLODE_X[index] - SET_X[index]) * damp, v));
  const y = useTransform(eased, (v) => lerp(SET_Y[index], SET_Y[index] + (EXPLODE_Y[index] - SET_Y[index]) * damp, v));
  const z = useTransform(eased, (v) => lerp(SET_Z[index], SET_Z[index] + (EXPLODE_Z[index] - SET_Z[index]) * damp, v));
  const rot = useTransform(eased, (v) => lerp(SET_R[index], SET_R[index] + (EXPLODE_R[index] - SET_R[index]) * damp, v));

  const transform = useMotionTemplate`translate3d(${x}px, ${y}px, ${z}px) rotateY(${rot}deg)`;

  const c = INK[plate.ink];

  return (
    <motion.div
      className={compact ? 'absolute left-1/2 top-1/2 w-[210px]' : 'absolute left-1/2 top-1/2 w-[276px] sm:w-[318px]'}
      style={{
        marginLeft: compact ? -105 : -159,
        marginTop: -50,
        transformStyle: 'preserve-3d',
        transform: reduced ? undefined : transform,
      }}
    >
      {/* Reference numeral, outside the plate on its own leader — the patent
          convention, and it keeps the plate itself uncluttered. */}
      <span
        className="absolute -left-8 -top-2.5 font-mono text-[10px] font-semibold tabular-nums"
        style={{ color: '#8A8F88' }}
        aria-hidden
      >
        {plate.numeral}
      </span>

      <div
        className="relative border px-4 py-3"
        style={{
          background: c.bg,
          borderColor: c.line,
          color: c.fg,
          boxShadow: plate.ink === 'void' ? '0 18px 40px -30px rgba(17,22,20,0.6)' : '0 22px 46px -28px rgba(17,22,20,0.75)',
        }}
      >
        {/* Hatching: the drawing convention for material, and the cheapest way
            to stop a solid plate reading as a flat colour swatch. */}
        {plate.ink !== 'void' && (
          <span
            className="pointer-events-none absolute inset-0 opacity-[0.13]"
            style={{
              backgroundImage: 'repeating-linear-gradient(135deg, rgba(255,255,255,.95) 0 1px, transparent 1px 6px)',
            }}
            aria-hidden
          />
        )}

        <div className="relative flex items-baseline justify-between gap-3">
          <p
            className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em]"
            style={{ color: plate.ink === 'void' ? '#1D4B37' : c.meta }}
          >
            {plate.stage}
          </p>
          <span
            className="size-1.5 shrink-0"
            style={{ background: plate.ink === 'void' ? '#8F5A14' : 'rgba(255,255,255,0.55)' }}
            aria-hidden
          />
        </div>

        <p className="relative mt-1.5 text-[15px] font-semibold leading-tight tracking-[-0.012em]">{plate.label}</p>
        <p className="relative mt-0.5 font-mono text-[10px] uppercase tracking-[0.08em]" style={{ color: c.meta }}>
          {plate.detail}
        </p>
      </div>
    </motion.div>
  );
}

export function AssemblyStage() {
  const hostRef = useRef<HTMLDivElement>(null);
  const reduced = useHydrationSafeReducedMotion();

  const { scrollYProgress } = useScroll({
    target: hostRef,
    offset: ['start start', 'end start'],
  });

  /* Calm and weighted: a low-stiffness, high-damping spring. Fast enough to
     respond, slow to settle, and it never overshoots — an assembly that
     bounces looks like a toy; an assembly that settles looks like machinery. */
  const progress = useSpring(scrollYProgress, {
    stiffness: 42,
    damping: 30,
    mass: 1.1,
    restDelta: 0.0008,
  });

  /* The whole figure turns as it opens. Two axes, small angles: this is a
     plate being turned on a table, not a coin spinning. */
  const worldRotY = useTransform(progress, [0, 1], [-14, 26]);
  const worldRotX = useTransform(progress, [0, 1], [9, -7]);
  const worldTransform = useMotionTemplate`rotateX(${worldRotX}deg) rotateY(${worldRotY}deg)`;

  return (
    <div
      ref={hostRef}
      className="relative h-[480px] w-full sm:h-[500px] lg:h-[570px]"
      style={{ perspective: '1500px', perspectiveOrigin: '50% 44%' }}
    >
      {/* Wrapper exists only to carry the idle drift. framer writes
          `transform` on the child below; if the drift shared that element the
          two would fight and the figure would judder. */}
      <div className={reduced ? 'absolute inset-0' : 'absolute inset-0 bp-assembly-breathe'} aria-hidden>
        <motion.div
          className="absolute inset-0"
          style={{
            transformStyle: 'preserve-3d',
            transform: reduced ? 'rotateX(6deg) rotateY(-12deg)' : worldTransform,
          }}
        >
          {/* The assembly axis, lying in the ground plane of the figure. A real
              dashed centre line, in true 3D, and it is what makes the plates
              read as threaded onto one mechanism rather than floating. */}
          <div
            className="absolute left-1/2 top-1/2 h-px w-[600px] -translate-x-1/2 -translate-y-1/2"
            style={{
              transform: 'rotateX(90deg) translateZ(-130px)',
              transformStyle: 'preserve-3d',
              backgroundImage: 'repeating-linear-gradient(90deg, rgba(29,75,55,0.45) 0 7px, transparent 7px 15px)',
            }}
          />

          {/* Visibility is decided on the CONTAINER, never on the children:
              a per-child `!hidden` / `!block` pair makes both sets render at
              lg+ (garbling the figure) and neither set render below lg
              (removing it entirely). Compact travels below lg, wide at lg+.
              The wrappers stay unstyled beyond display: any transform-like
              property on them would make them the containing block for the
              absolutely-positioned plates and fly the figure to the top. */}
          <div className="lg:hidden" aria-hidden>
            {PLATES.map((plate, i) => (
              <Plate3D key={`c-${plate.numeral}`} plate={plate} index={i} progress={progress} compact />
            ))}
          </div>

          <div className="hidden lg:block">
            {PLATES.map((plate, i) => (
              <Plate3D key={`w-${plate.numeral}`} plate={plate} index={i} progress={progress} compact={false} />
            ))}
          </div>
        </motion.div>
      </div>

      {/* The caption and the accessible name sit OUTSIDE the 3D world on
          purpose: anything inside preserve-3d is flattened out of the
          accessibility tree in some browsers, and text selection across a
          preserve-3d subtree is unreliable. The figure is decorative; the
          same five stages are real text further down the page. */}
      <p className="absolute bottom-0 left-0 font-mono text-[10px] uppercase tracking-[0.16em]" style={{ color: '#8A8F88' }}>
        Fig. 1 — the growth mechanism, assembled
      </p>
    </div>
  );
}
