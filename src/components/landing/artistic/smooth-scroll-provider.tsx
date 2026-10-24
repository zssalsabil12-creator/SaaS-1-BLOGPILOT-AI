'use client';

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type Lenis from 'lenis';

type SmoothScrollApi = {
  lenis: Lenis | null;
  ready: boolean;
  /**
   * Normalized scroll velocity in [-1, 1], mutated in place by the ticker so
   * consumers can read it every frame without a re-render. It also drives the
   * `--sv` custom property for CSS-side velocity reactions.
   */
  velocity: { current: number };
};

const IDLE_VELOCITY = { current: 0 };

const SmoothScrollContext = createContext<SmoothScrollApi>({
  lenis: null,
  ready: false,
  velocity: IDLE_VELOCITY,
});

export function useSmoothScroll() {
  return useContext(SmoothScrollContext);
}

/**
 * SmoothScrollProvider — one clock for the whole landing experience.
 *
 * Lenis owns the eased scroll value; GSAP's ticker drives `lenis.raf` so
 * scroll, ScrollTrigger, framer-motion and the WebGL render loop all read the
 * same time base. Two independent requestAnimationFrame loops is what makes
 * scroll-linked work jitter, so nothing else on the page may start its own.
 *
 * Everything is inert when `prefers-reduced-motion: reduce` is set: Lenis is
 * never constructed, native scrolling is untouched, and the context resolves
 * with `lenis: null` so callers fall back to CSS `scroll-behavior`.
 */
export function SmoothScrollProvider({
  children,
  enabled = true,
}: {
  children: ReactNode;
  enabled?: boolean;
}) {
  const velocityRef = useRef({ current: 0 });
  const [api, setApi] = useState<SmoothScrollApi>(() => ({
    lenis: null,
    ready: false,
    velocity: velocityRef.current,
  }));
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    if (!enabled) return;
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    let cancelled = false;
    let lenis: Lenis | null = null;
    let cleanup: (() => void) | undefined;

    void (async () => {
      const [{ default: LenisCtor }, { gsap }, { ScrollTrigger }] = await Promise.all([
        import('lenis'),
        import('gsap'),
        import('gsap/ScrollTrigger'),
      ]);
      if (cancelled) return;

      gsap.registerPlugin(ScrollTrigger);

      lenis = new LenisCtor({
        duration: 1.05,
        easing: (t: number) => Math.min(1, 1.001 - 2 ** (-10 * t)),
        smoothWheel: true,
        wheelMultiplier: 0.95,
        touchMultiplier: 1.6,
        autoRaf: false,
      });
      lenisRef.current = lenis;

      lenis.on('scroll', ScrollTrigger.update);

      // Velocity feeds two consumers from one source: the WebGL hero reads it
      // through the context ref, and CSS reads `--sv` (clamped to -1..1) for
      // card micro-parallax. The property is only written when it actually
      // moves so a still page costs nothing.
      const root = document.documentElement;
      let lastVelocityVar = 0;
      const onTick = (time: number) => {
        lenis?.raf(time * 1000);
        const raw = lenis?.velocity ?? 0;
        const normalized = Math.max(-1, Math.min(1, raw / 50));
        velocityRef.current.current = normalized;
        const quantized = Math.round(normalized * 100) / 100;
        if (quantized !== lastVelocityVar) {
          lastVelocityVar = quantized;
          root.style.setProperty('--sv', String(quantized));
        }
      };
      gsap.ticker.add(onTick);
      gsap.ticker.lagSmoothing(0);

      const onResize = () => ScrollTrigger.refresh();
      window.addEventListener('resize', onResize, { passive: true });

      // Route every in-page hash link through Lenis so the whole page
      // navigates on one easer. Links to another route's hash (`/#pricing`)
      // are left to the router; only same-document targets are intercepted.
      const onHashClick = (event: MouseEvent) => {
        if (event.defaultPrevented) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;

        const anchor = (event.target as HTMLElement | null)?.closest('a[href]');
        if (!anchor) return;

        const href = anchor.getAttribute('href');
        if (!href || href.startsWith('http') || href.startsWith('mailto:')) return;

        const [path, hash] = href.split('#');
        if (!hash) return;
        if (path && path !== window.location.pathname) return;

        const target = document.getElementById(hash);
        if (!target) return;

        event.preventDefault();
        lenis?.scrollTo(target, { offset: -84 });
        window.history.pushState(null, '', `#${hash}`);
      };
      document.addEventListener('click', onHashClick);

      ScrollTrigger.refresh();
      setApi({ lenis, ready: true, velocity: velocityRef.current });

      cleanup = () => {
        document.removeEventListener('click', onHashClick);
        window.removeEventListener('resize', onResize);
        gsap.ticker.remove(onTick);
        gsap.ticker.lagSmoothing(500, 33);
        root.style.removeProperty('--sv');
        velocityRef.current.current = 0;
        lenisRef.current = null;
        lenis?.destroy();
      };
    })();

    return () => {
      cancelled = true;
      cleanup?.();
      setApi({ lenis: null, ready: false, velocity: velocityRef.current });
    };
  }, [enabled]);

  return (
    <SmoothScrollContext.Provider value={api}>
      {children}
    </SmoothScrollContext.Provider>
  );
}
