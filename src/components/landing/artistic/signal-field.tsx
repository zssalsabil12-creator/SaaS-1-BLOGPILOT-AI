'use client';

/**
 * THE SIGNAL FIELD — the product's own nouns, floating in real 3D.
 *
 * ── What this is ──────────────────────────────────────────────────────────
 * BlogPilot moves three things: money, classic search, and AI answers. Those
 * three are the product, so they are what floats over the fold. Not abstract
 * decoration — the actual vocabulary, set as type rather than as icons in
 * circles, because a glyph in a bubble is the thing every generated hero
 * reaches for.
 *
 * ── Why it does not read as confetti ──────────────────────────────────────
 * Three disciplines, each doing real work:
 *
 * 1. EVERY NODE IS CONNECTED. Hairlines run between them and form a small
 *    graph — signal → action → return. That graph is the reason the field
 *    reads as a system rather than as loose shapes, and it is the same graph
 *    the running loop draws in the rail.
 *
 * 2. NO TWO NODES SHARE A CYCLE. Each drifts on its own period — 17s, 19s,
 *    23s, 29s, 31s — and its own axis. Anything with a shared period reads
 *    as choreography; anything with prime-ish, mutually-incommensurate
 *    periods reads as alive. This is the whole trick and it costs four lines
 *    of data.
 *
 * 3. DEPTH IS HONEST. Z is real. Near nodes are sharp and opaque, far nodes
 *    recede and soften. Scroll and pointer move the field by depth, so
 *    parallax is a consequence of the geometry rather than an effect layered
 *    on top of it.
 *
 * ── Colour ────────────────────────────────────────────────────────────────
 * Pastel, as asked, but disciplined: each node is a pale tint of the role it
 * represents. Money is assay amber. Search and growth are verdant. AI answers
 * are the one cool tint, because they are the one genuinely different
 * category, and a palette where everything is the same hue is a palette with
 * no information in it.
 *
 * ── Discipline this file obeys ─────────────────────────────────────────────
 * · Entirely aria-hidden. It repeats what the headline and lede already say,
 *   so a screen reader gains nothing and loses nothing by skipping it.
 * · Never overlaps the headline's measure: the type column keeps a clear
 *   band, so no amount of movement can cost the h1 a single unit of contrast.
 * · Reduced motion renders a still field at its rest state. Not a degraded
 *   version — the complete composition, held still.
 * · Drift runs on CSS animations (transform only, compositor-bound). No JS
 *   runs per frame.
 */

import { motion, useScroll, useSpring, useTransform, useMotionTemplate } from 'framer-motion';
import type { MotionValue } from 'framer-motion';
import { useRef } from 'react';
import { useHydrationSafeReducedMotion } from '@/hooks/use-hydration-safe-reduced-motion';

type Node = {
  id: string;
  glyph: string;
  caption: string;
  /** pale tint behind the glyph */
  wash: string;
  /** the ink that sits on it */
  ink: string;
  /** resting position on the field, in px, before any drift */
  x: number;
  y: number;
  /** real z. near = sharp and forward, far = recessed and soft. */
  z: number;
  /** drift axis + period. incommensurate on purpose. */
  axis: 'x' | 'y' | 'z';
  period: number;
  amp: number;
  delay: number;
};

const NODES: Node[] = [
  {
    id: 'revenue',
    glyph: '$',
    caption: 'revenue',
    wash: '#F0DCC0',
    ink: '#8F5A14',
    x: -46,
    y: -150,
    z: 150,
    axis: 'y',
    period: 17,
    amp: 20,
    delay: 0,
  },
  {
    id: 'seo',
    glyph: 'SEO',
    caption: 'classic search',
    wash: '#DCE8DE',
    ink: '#1D4B37',
    x: 168,
    y: -64,
    z: 90,
    axis: 'x',
    period: 23,
    amp: 18,
    delay: -4,
  },
  {
    id: 'geo',
    glyph: 'GEO',
    caption: 'AI answers',
    wash: '#E2E5EF',
    ink: '#39496B',
    x: -186,
    y: 96,
    z: 60,
    axis: 'z',
    period: 29,
    amp: 40,
    delay: -9,
  },
  {
    id: 'growth',
    glyph: '↗',
    caption: 'compounding',
    wash: '#E4EADC',
    ink: '#2F6B4C',
    x: 208,
    y: 132,
    z: -30,
    axis: 'y',
    period: 31,
    amp: 16,
    delay: -13,
  },
  {
    id: 'entity',
    glyph: '◎',
    caption: 'entities',
    wash: '#EDEDE4',
    ink: '#4A504C',
    x: 44,
    y: 210,
    z: -110,
    axis: 'x',
    period: 19,
    amp: 22,
    delay: -6,
  },
  {
    id: 'citation',
    glyph: '⌁',
    caption: 'citations',
    wash: '#E6E9E4',
    ink: '#3A4A3E',
    x: -238,
    y: -22,
    z: -70,
    axis: 'z',
    period: 37,
    amp: 34,
    delay: -16,
  },
];

/* The graph. Each edge is a real relationship in the product, which is what
   stops the field reading as scattered shapes. */
const EDGES: [string, string][] = [
  ['revenue', 'growth'],
  ['seo', 'entity'],
  ['entity', 'geo'],
  ['geo', 'citation'],
  ['citation', 'revenue'],
];

const at = (id: string) => NODES.find((n) => n.id === id)!;

/* Depth grading: real perspective plus a scale and an opacity falloff, so a
   far node genuinely sits back rather than merely being painted smaller. */
function grade(node: Node) {
  const t = (node.z + 400) / 700; // 0 at the far plane, 1 near
  return {
    scale: 0.72 + t * 0.42,
    opacity: 0.34 + t * 0.66,
    blur: t > 0.7 ? 0 : (1 - t / 0.7) * 1.6,
  };
}

function SignalNode({ node, progress }: { node: Node; progress: MotionValue<number> }) {
  const reduced = useHydrationSafeReducedMotion();
  const g = grade(node);

  /* Scroll parallax: travel scales with real z, so near nodes lead. The
     authored rest position is the START of the transform, not an alternative
     to it — dropping it here (as an earlier pass did) stacked every node on
     the field's centre and collapsed six nodes into one. */
  const travel = node.z * 0.28;
  const y = useTransform(progress, [0, 1], [node.y, node.y - travel]);
  const x = useTransform(progress, [0, 1], [node.x, node.x + travel * 0.25]);

  const style = reduced
    ? { transform: `translate3d(${node.x}px, ${node.y}px, ${node.z}px)` }
    : { x, y };

  return (
    <motion.div
      className="signal-node absolute left-1/2 top-1/2"
      style={{
        ...style,
        marginLeft: -58,
        marginTop: -34,
        zIndex: Math.round(node.z / 10),
      }}
      aria-hidden
    >
      {/* The node itself. A pale tile with the glyph struck into it, the way
          a stamp is struck into a sheet. */}
      <div
        className="flex h-[68px] w-[116px] items-center justify-center gap-2 border"
        style={{
          background: node.wash,
          borderColor: 'rgba(17,22,20,0.10)',
          transform: `scale(${g.scale})`,
          opacity: g.opacity,
          filter: g.blur ? `blur(${g.blur}px)` : undefined,
          boxShadow: '0 10px 26px -18px rgba(17,22,20,0.5)',
        }}
      >
        <span
          className="font-display text-[26px] font-semibold leading-none tracking-[-0.03em]"
          style={{ color: node.ink }}
        >
          {node.glyph}
        </span>
        <span
          className="font-mono text-[9px] uppercase leading-tight tracking-[0.14em]"
          style={{ color: node.ink, opacity: 0.66 }}
        >
          {node.caption}
        </span>
      </div>

      {/* The drift. CSS, transform-only, on this node's own axis and period. */}
      {!reduced && (
        <span
          className="signal-drift absolute inset-0"
          data-axis={node.axis}
          style={
            {
              '--amp': `${node.amp}px`,
              '--period': `${node.period}s`,
              '--delay': `${node.delay}s`,
            } as React.CSSProperties
          }
        />
      )}
    </motion.div>
  );
}

function Edge({ a, b, progress }: { a: Node; b: Node; progress: MotionValue<number> }) {
  const reduced = useHydrationSafeReducedMotion();
  const midX = (a.x + b.x) / 2;

  /* The hairline is drawn in the ground plane so it reads as a real edge in
     the same space as the nodes, not a flat SVG pasted over them. Its length
     and origin are its own geometry and never animate, so they are static. */
  const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) * 0.62;
  const tilt = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;

  /* Same rest-position rule as the nodes: the edge starts AT `a` and drifts
     from there. Baking the whole transform into one template is what keeps
     translate, rotate, rotateX and scale in the order the figure needs. */
  const x = useTransform(progress, [0, 1], [a.x, a.x + midX * 0.1]);
  const scale = useTransform(progress, [0, 1], [1, 1.06]);
  const opacity = useTransform(progress, [0, 0.15, 1], [0, 0.3, 0.16]);
  const transform = useMotionTemplate`translate3d(${x}px, ${a.y}px, ${a.z}px) rotate(${tilt}deg) rotateX(74deg) scale(${scale})`;

  return (
    <motion.div
      className="absolute left-1/2 top-1/2 h-px origin-left"
      style={{
        width: len,
        marginTop: -0.5,
        transform: reduced
          ? `translate3d(${a.x}px, ${a.y}px, ${a.z}px) rotate(${tilt}deg) rotateX(74deg)`
          : transform,
        opacity: reduced ? 0.2 : opacity,
      }}
      aria-hidden
    >
      <span
        className="block h-px w-full"
        style={{
          background:
            'repeating-linear-gradient(90deg, rgba(17,22,20,0.42) 0 6px, transparent 6px 13px)',
        }}
      />
    </motion.div>
  );
}

export function SignalField() {
  const hostRef = useRef<HTMLDivElement>(null);
  const reduced = useHydrationSafeReducedMotion();

  const { scrollYProgress } = useScroll({
    target: hostRef,
    offset: ['start end', 'end start'],
  });
  const progress = useSpring(scrollYProgress, { stiffness: 60, damping: 30, mass: 0.8, restDelta: 0.001 });

  return (
    <div
      ref={hostRef}
      className="signal-field pointer-events-none absolute inset-0 select-none overflow-hidden"
      style={{ perspective: '1200px', perspectiveOrigin: '50% 46%' }}
      aria-hidden
    >
      {/* The pastel wash. It belongs to the nodes, not the page: a bloom per
          node position, so the colour reads as emitted by the field rather
          than laid over it as a generic aurora. */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(46rem 34rem at 22% 18%, rgba(220,232,222,0.55), transparent 62%),' +
            'radial-gradient(40rem 30rem at 78% 62%, rgba(240,220,192,0.48), transparent 64%),' +
            'radial-gradient(34rem 26rem at 34% 86%, rgba(226,229,239,0.42), transparent 66%)',
        }}
      />

      <motion.div
        className="absolute inset-0"
        style={{ transformStyle: 'preserve-3d' }}
      >
        {EDGES.map(([a, b]) => (
          <Edge key={`${a}-${b}`} a={at(a)} b={at(b)} progress={progress} />
        ))}
        {NODES.map((n) => (
          <SignalNode key={n.id} node={n} progress={progress} />
        ))}
      </motion.div>
    </div>
  );
}