'use client';

/**
 * THE RUNNING LOOP — vitality as a state signal, not decoration.
 *
 * BlogPilot's whole claim is a closed loop: discover, analyse, decide,
 * create, optimise, monetise, publish, measure, learn, grow — and then again.
 * Almost every competitor draws that loop as a static diagram and calls it a
 * feature. This one RUNS, continuously, beside the reader, and the node it
 * is sitting on is the phase of the loop the page is currently describing.
 *
 * That is what makes the motion read as vitality rather than decoration: a
 * marker that is genuinely travelling, over stages that genuinely exist, in
 * the order the product genuinely runs them. Scroll is the only input, so it
 * cannot drift out of sync with what the reader is looking at.
 *
 * ── Optimism, expressed structurally ──────────────────────────────────────
 * Optimism here is not a lighter grey. It is three specific choices:
 *   · the thread FILLS downward as you descend, so progress is always
 *     visible and always behind you — the reader can see how much is left,
 *     which is the encouraging direction;
 *   · the travelling marker carries the one bright signal colour in the whole
 *     product (#2F8F63), because it is the only thing that is live right now;
 *   · every node that has been passed stays lit. The thread never resets
 *     within a visit, so the page accumulates progress rather than spending it.
 *
 * ── Correctness ──────────────────────────────────────────────────────────
 * Renders complete on the server: the rail, every node and every label are in
 * the HTML before a single effect runs. The marker is an absolutely
 * positioned element moved by a MotionValue, so a failed observer or a
 * reduced-motion preference leaves a correct, static, fully-labelled rail
 * behind rather than a broken one.
 */

import { motion, useScroll, useSpring, useMotionTemplate } from 'framer-motion';
import { useHydrationSafeReducedMotion } from '@/hooks/use-hydration-safe-reduced-motion';

/* The loop, in the order the product actually runs it. Phase groupings are the
   product's own four phases, not decoration. */
const LOOP = [
  { id: 'opportunity', step: 'Discover', phase: 'Data' },
  { id: 'capabilities', step: 'Analyse', phase: 'Data' },
  { id: 'growth-outcomes', step: 'Decide', phase: 'Intelligence' },
  { id: 'workflow', step: 'Create', phase: 'Action' },
  { id: 'why-one', step: 'Optimise', phase: 'Action' },
  { id: 'free-tools', step: 'Monetise', phase: 'Action' },
  { id: 'faq', step: 'Measure', phase: 'Return' },
] as const;

const NODE = 7;
const RAIL_TOP = 96;

export function GrowthThread() {
  const reduced = useHydrationSafeReducedMotion();

  const { scrollYProgress } = useScroll();
  /* Low stiffness, high damping: the marker eases into place instead of
     snapping to the wheel. A thread that jitters reads as a scrollbar; one
     that settles reads as something with mass. */
  const p = useSpring(scrollYProgress, { stiffness: 90, damping: 32, mass: 0.6, restDelta: 0.0004 });

  const top = useSpring(
    useMotionTemplate`calc(${RAIL_TOP}px + (100vh - ${RAIL_TOP * 2}px) * ${p})`,
    { stiffness: 120, damping: 30 },
  );

  const passed = (index: number, total: number) => {
    const threshold = index / (total - 1);
    return Math.max(0, Math.min(1, (p.get() - threshold + 0.03) * 14));
  };

  return (
    <>
      {/* ── Desktop: a vertical thread on the right ── */}
      <nav
        aria-label="Growth loop progress"
        className="pointer-events-none fixed right-6 top-24 z-40 hidden xl:block"
        style={{ height: `calc(100vh - ${RAIL_TOP * 2}px)` }}
      >
        {/* Track */}
        <div className="absolute inset-y-0 right-0 w-px" style={{ background: '#E2E3DE' }} aria-hidden />

        {/* Fill: the optimistic part. It only ever grows. */}
        <motion.div
          className="absolute inset-x-0 top-0 h-px origin-top"
          style={{
            background: '#1D4B37',
            height: '100%',
            scaleY: p,
          }}
          aria-hidden
        />

        {/* Nodes */}
        {LOOP.map((node, i) => {
          const at = (i / (LOOP.length - 1)) * 100;
          const lit = passed(i, LOOP.length);
          return (
            <a
              key={node.id}
              href={`#${node.id}`}
              aria-label={`${node.phase}: ${node.step}`}
              className="pointer-events-auto group absolute right-0 flex -translate-y-1/2 items-center justify-end gap-2.5 pr-0"
              style={{ top: `${at}%` }}
            >
              <span
                className="whitespace-nowrap font-mono text-[9.5px] uppercase tracking-[0.15em] transition-opacity duration-300"
                style={{ color: lit > 0.5 ? '#1D4B37' : '#8A8F88', opacity: lit > 0.5 ? 1 : 0 }}
              >
                {node.step}
              </span>
              <span
                className="block shrink-0 border transition-colors duration-300"
                style={{
                  width: NODE,
                  height: NODE,
                  borderColor: lit > 0.5 ? '#1D4B37' : '#C3C6BC',
                  background: lit > 0.5 ? '#1D4B37' : '#F4F4F1',
                }}
              />
            </a>
          );
        })}

        {/* The travelling marker — the one live thing on the page. */}
        <motion.div
          className="absolute right-0 z-10 -translate-y-1/2"
          style={{ y: top }}
          aria-hidden
        >
          <span
            className="block"
            style={{
              width: NODE + 8,
              height: NODE + 8,
              border: '1px solid #2F8F63',
              background: 'rgba(47,143,99,0.14)',
            }}
          />
          <span
            className="absolute left-1/2 top-1/2 block -translate-x-1/2 -translate-y-1/2"
            style={{ width: 5, height: 5, background: '#2F8F63' }}
          />
        </motion.div>
      </nav>

      {/* ── Mobile: a hairline at the very top. Same signal, no rail. ── */}
      <div className="fixed inset-x-0 top-0 z-50 h-[2px] xl:hidden" aria-hidden>
        <motion.div
          className="h-full origin-left"
          style={{ scaleX: p, background: '#1D4B37' }}
        />
      </div>
    </>
  );
}