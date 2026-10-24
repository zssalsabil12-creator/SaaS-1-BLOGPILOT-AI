'use client';

/**
 * Hydration-safe reduced-motion hook.
 *
 * Why this file exists: framer-motion's own `useReducedMotion()` returns
 * `null` on the server (no `matchMedia`) and the real boolean on the client.
 * Any component that BRANCHES its markup on that value — a sticky stage vs a
 * static grid, a ring card vs a plain article, an animated bar vs a static one
 * — renders a different DOM tree on each side, and React 19 throws:
 *
 *   "Hydration failed because the server rendered HTML didn't match the client"
 *
 * Then it discards the whole server tree and re-renders on the client, which
 * also re-triggers the next-themes inline-script warning.
 *
 * Pattern used here is the same one as `use-hydration-safe-time`:
 * `useSyncExternalStore` with a CONSTANT server snapshot.
 *
 *   - During SSR and hydration React uses `getServerSnapshot` → always `false`
 *     → the server and the hydrating client always agree on the full-motion
 *     markup, so there is zero mismatch risk.
 *   - Immediately after hydration React re-reads `getSnapshot` → if the visitor
 *     genuinely prefers reduced motion, the component re-renders into the
 *     quiet path, with no effect, timer, or setState-in-effect cascade.
 *
 * The tradeoff is deliberate: a reduced-motion visitor gets one extra render
 * after hydration instead of a broken hydration pass. Correctness wins.
 *
 * Note: `MotionConfig reducedMotion="user"` only tells framer how to *play*
 * animations it already renders. It does NOT make branching markup safe, which
 * is why this hook has to exist alongside it.
 */

import { useSyncExternalStore } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

function getSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(QUERY).matches;
}

/** Constant on purpose: this is the value React renders with on both sides. */
function getServerSnapshot(): boolean {
  return false;
}

function subscribe(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const mql = window.matchMedia(QUERY);
  mql.addEventListener('change', onStoreChange);
  return () => mql.removeEventListener('change', onStoreChange);
}

/**
 * Returns `false` on the server AND during hydration, then flips to the real
 * preference straight after hydration. Safe to branch markup on.
 */
export function useHydrationSafeReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
