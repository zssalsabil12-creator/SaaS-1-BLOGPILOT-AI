'use client';

/**
 * Hydration-safe time hooks.
 *
 * Why this file exists: `new Date()`, `Date.now()`, `Intl.DateTimeFormat` with
 * a locale-dependent format, and hour-of-day greetings are all
 * NON-DETERMINISTIC during render. The server renders one value, the browser
 * renders another (different clock, different timezone, different locale), and
 * React 19 recovers from the mismatch by discarding the server HTML —
 * producing the "Hydration failed because the server rendered HTML didn't
 * match the client" error, a full client re-render, and (via next-themes) the
 * "Encountered a script tag while rendering React component" warning.
 *
 * Pattern used by every hook below: `useSyncExternalStore` with a constant
 * server snapshot and a getSnapshot that reads the real clock ONLY on the
 * client. React guarantees:
 *   - during SSR and hydration it uses `getServerSnapshot` → deterministic,
 *     identical output on both sides (zero mismatch risk);
 *   - immediately after hydration it re-renders with `getSnapshot` → the real
 *     value appears without effects, timers, or setState-in-effect cascades.
 *
 * Rules:
 * - Never call `new Date()` / `Date.now()` in a component render body.
 * - Prefer these hooks over hand-rolled mounted-gating (which React's lint
 *   rules now flag as cascading-render hazards).
 * - Event handlers and effects may use the raw clock freely.
 */

import { useSyncExternalStore } from 'react';

const noopSubscribe = () => () => {};

/**
 * Current calendar year. `fallbackYear` is what SSR and the hydration pass
 * render; pass the year the copy was last reviewed so a stale-frozen value
 * stays plausible. The real year replaces it right after hydration.
 */
export function useCurrentYear(fallbackYear: number): number {
  return useSyncExternalStore(
    noopSubscribe,
    () => new Date().getFullYear(),
    () => fallbackYear,
  );
}

/**
 * Time-of-day greeting. `fallback` is what SSR and hydration render — choose
 * something neutral ("Welcome") so a frozen value never reads as wrong.
 */
export function useTimeGreeting(fallback = 'Welcome'): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => {
      const h = new Date().getHours();
      return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
    },
    () => fallback,
  );
}

/**
 * Today's date formatted with a FIXED locale (hydration requires
 * locale-independent output). `fallback` (default '') is rendered during SSR
 * and hydration; callers should tolerate it being the fallback on first paint.
 */
export function useTodayFormatted(
  locale = 'en-US',
  options: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric' },
): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => {
      try {
        return new Intl.DateTimeFormat(locale, options).format(new Date());
      } catch {
        return '';
      }
    },
    () => '',
  );
}

/**
 * Wall-clock "now". SSR and hydration both get the DETERMINISTIC UTC-month
 * anchor (see `utcMonthAnchor`); the real local time appears right after
 * hydration. Use for calendar grids and "today" highlights that must exist at
 * first paint without mismatches.
 */
export function useHydratedNow(): Date {
  return useSyncExternalStore(
    noopSubscribe,
    () => new Date(),
    utcMonthAnchor,
  );
}

/**
 * Deterministic clock anchor shared by server and hydration: the 15th of the
 * current UTC month at 12:00 local time. The 15th is never ambiguous across
 * timezones/DST and the value only changes when the UTC month rolls over, so
 * server-rendered HTML and the hydration pass always agree. Also usable
 * directly as a `useState` initializer (e.g. calendar cursors).
 */
export function utcMonthAnchor(): Date {
  const n = new Date();
  return new Date(n.getUTCFullYear(), n.getUTCMonth(), 15, 12, 0, 0);
}
