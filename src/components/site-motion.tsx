'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const FINE_POINTER_QUERY = '(hover: hover) and (pointer: fine)';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function hasFinePointer(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(FINE_POINTER_QUERY).matches;
}

type LenisInstance = {
  raf: (time: number) => void;
  scrollTo: (target: number | string | HTMLElement, options?: Record<string, unknown>) => void;
  destroy: () => void;
};

/* ------------------------------------------------------------------ *
 * Spotlight + progress rail — one rAF-throttled pointer/scroll pair.
 * Both write custom properties on <html>, so the frame cost is a couple
 * of style writes and no React render.
 * ------------------------------------------------------------------ */
function useAmbientLayer(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const root = document.documentElement;

    let frame = 0;
    let nextX = 0;
    let nextY = 0;
    let pointerDirty = false;

    const flush = () => {
      frame = 0;
      if (pointerDirty) {
        pointerDirty = false;
        root.style.setProperty('--mx', `${nextX}px`);
        root.style.setProperty('--my', `${nextY}px`);
      }
      const doc = document.documentElement;
      const max = doc.scrollHeight - window.innerHeight;
      const progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      root.style.setProperty('--site-progress', progress.toFixed(4));
    };

    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(flush);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!hasFinePointer()) return;
      nextX = event.clientX;
      nextY = event.clientY;
      pointerDirty = true;
      root.dataset.finePointer = '1';
      schedule();
    };

    const onScroll = () => schedule();

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    flush();

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
      delete root.dataset.finePointer;
      root.style.removeProperty('--mx');
      root.style.removeProperty('--my');
      root.style.removeProperty('--site-progress');
    };
  }, [active]);
}

/* ------------------------------------------------------------------ *
 * Reveal / tilt / magnetic — one scan, one observer set.
 *
 * Elements opt in with attributes so any page (server or client) gets the
 * motion by adding `data-reveal`, `data-tilt` or `data-magnetic`. The scan
 * re-runs on route change and on a debounced DOM mutation pass, which is
 * what lets the free-tool pages animate results that arrive later.
 * ------------------------------------------------------------------ */
function useInteractionLayer(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const root = document.querySelector<HTMLElement>('#main-content') ?? document.body;
    if (prefersReducedMotion()) return;

    const seen = new WeakSet<Element>();

    const reveal = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-revealed');
          reveal.unobserve(entry.target);
        }
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.06 },
    );

    const bindTilt = (element: HTMLElement) => {
      if (seen.has(element)) return;
      seen.add(element);
      if (!hasFinePointer()) return;
      const onMove = (event: PointerEvent) => {
        const rect = element.getBoundingClientRect();
        const px = (event.clientX - rect.left) / rect.width - 0.5;
        const py = (event.clientY - rect.top) / rect.height - 0.5;
        element.style.setProperty('--tilt-x', `${(-py * 5).toFixed(2)}deg`);
        element.style.setProperty('--tilt-y', `${(px * 7).toFixed(2)}deg`);
        element.dataset.tilting = 'true';
      };
      const onLeave = () => {
        element.style.setProperty('--tilt-x', '0deg');
        element.style.setProperty('--tilt-y', '0deg');
        element.dataset.tilting = 'false';
      };
      element.addEventListener('pointermove', onMove);
      element.addEventListener('pointerleave', onLeave);
    };

    const bindMagnetic = (element: HTMLElement) => {
      if (seen.has(element)) return;
      seen.add(element);
      if (!hasFinePointer()) return;
      const strength = Number(element.dataset.magnetic) || 10;
      const onMove = (event: PointerEvent) => {
        const rect = element.getBoundingClientRect();
        const dx = ((event.clientX - (rect.left + rect.width / 2)) / rect.width) * strength * 2;
        const dy = ((event.clientY - (rect.top + rect.height / 2)) / rect.height) * strength * 2;
        element.style.translate = `${dx.toFixed(2)}px ${dy.toFixed(2)}px`;
      };
      const onLeave = () => {
        element.style.translate = '0px 0px';
      };
      element.addEventListener('pointermove', onMove);
      element.addEventListener('pointerleave', onLeave);
    };

    let frame = 0;
    const scan = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        root.querySelectorAll<HTMLElement>('[data-reveal]:not(.is-revealed)').forEach((element) => {
          reveal.observe(element);
        });
        root.querySelectorAll<HTMLElement>('[data-tilt]').forEach(bindTilt);
        root.querySelectorAll<HTMLElement>('[data-magnetic]').forEach(bindMagnetic);
      });
    };

    scan();

    /* Failsafe: content that is already on screen must never stay hidden.
       If the observer has not fired for an element that is in the viewport
       (a busy main thread, a restored scroll position, an odd container),
       show it anyway. */
    const failsafe = window.setInterval(() => {
      const vh = window.innerHeight;
      root.querySelectorAll<HTMLElement>('[data-reveal]:not(.is-revealed)').forEach((element) => {
        const rect = element.getBoundingClientRect();
        if (rect.top < vh * 0.96 && rect.bottom > 0) {
          element.classList.add('is-revealed');
          reveal.unobserve(element);
        }
      });
    }, 900);

    let mutationTimer = 0;
    const mutations = new MutationObserver(() => {
      window.clearTimeout(mutationTimer);
      mutationTimer = window.setTimeout(scan, 220);
    });
    mutations.observe(root, { childList: true, subtree: true });

    return () => {
      reveal.disconnect();
      mutations.disconnect();
      window.clearTimeout(mutationTimer);
      window.clearInterval(failsafe);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [active]);
}

/* ------------------------------------------------------------------ *
 * Smooth scroll — the same eased clock the landing page runs on, minus
 * the ScrollTrigger wiring (nothing here is scrubbed). Same-document hash
 * links are routed through Lenis so anchor jumps share one easer.
 * ------------------------------------------------------------------ */
function useSmoothScroll(active: boolean, lenisRef: React.RefObject<LenisInstance | null>) {
  useEffect(() => {
    if (!active) return;
    if (typeof window === 'undefined') return;
    if (prefersReducedMotion()) return;

    let cancelled = false;
    let lenis: LenisInstance | null = null;
    let raf = 0;
    let cleanup: (() => void) | undefined;

    void (async () => {
      const { default: LenisCtor } = await import('lenis');
      if (cancelled) return;

      const instance = new (LenisCtor as unknown as {
        new (options: Record<string, unknown>): LenisInstance;
      })({
        duration: 1.05,
        easing: (t: number) => Math.min(1, 1.001 - 2 ** (-10 * t)),
        smoothWheel: true,
        wheelMultiplier: 0.95,
        touchMultiplier: 1.6,
        autoRaf: true,
      });
      lenis = instance;
      lenisRef.current = instance;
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

      cleanup = () => {
        document.removeEventListener('click', onHashClick);
        lenis?.destroy();
      };
    })();

  return () => {
    cancelled = true;
    if (raf) cancelAnimationFrame(raf);
    cleanup?.();
    lenisRef.current = null;
  };
}, [active, lenisRef]);
}

/* ------------------------------------------------------------------ *
 * SiteMotion — the public-surface wrapper.
 *
 * `smoothScroll` is false wherever another owner already drives the
 * scroll clock (the landing page runs its own Lenis + GSAP ticker) or the
 * shell never scrolls (the fixed dashboard, the auth split).
 * ------------------------------------------------------------------ */
export function SiteMotion({
  children,
  smoothScroll = true,
}: {
  children: React.ReactNode;
  smoothScroll?: boolean;
}) {
  const pathname = usePathname();
  const active = Boolean(pathname);
  const lenisRef = useRef<LenisInstance | null>(null);

  useAmbientLayer(active);
  useInteractionLayer(active);
  useSmoothScroll(active && smoothScroll, lenisRef);

  // Route changes swap the page under this wrapper without remounting it,
  // so the eased clock is snapped back to the top for every navigation.
  useEffect(() => {
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { immediate: true });
    } else {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
    document.documentElement.style.setProperty('--site-progress', '0');
  }, [pathname]);

  return (
    <div className="site-motion" data-site-motion="">
      <noscript>
        <style>{`[data-reveal]{opacity:1 !important;transform:none !important}`}</style>
      </noscript>
      <div className="site-spotlight" aria-hidden="true" />
      <div className="site-progress" aria-hidden="true">
        <div className="site-progress__fill" />
      </div>
      <div className="relative z-[1]">{children}</div>
    </div>
  );
}
