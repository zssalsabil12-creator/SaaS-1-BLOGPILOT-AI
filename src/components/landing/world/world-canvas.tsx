'use client';

import { useEffect, useRef, useState } from 'react';
import type { MotionValue } from 'framer-motion';
import type { WorldHandle } from './world-scene';

/**
 * WorldCanvas — the single fixed WebGL surface under the whole landing page.
 *
 * SSR renders the host div and an empty, inert canvas; the CSS fallback scene
 * underneath is the first-paint world, and the real scene composites over it
 * once the bundle resolves. A missing WebGL context leaves the fallback
 * exactly as it was. `prefers-reduced-motion` does NOT disable the world —
 * it renders the real scene as a STATIC frame at the hero camera (one paint,
 * re-painted only on resize), so motion-sensitive visitors still see the
 * designed world, just with nothing animating.
 *
 * The camera path is calibrated from the live document: every element marked
 * `data-station` is measured once after layout, and its mid-screen scroll
 * fraction is handed to the scene, so the camera arrives at each chapter with
 * that chapter in frame. No scroll work triggers a React render — progress
 * and velocity are read through `.get()` inside the scene's own frame loop.
 */
export function WorldCanvas({
  progress,
  velocity,
}: {
  progress: MotionValue<number>;
  /** Normalized scroll velocity ref shared by the SmoothScrollProvider ticker. */
  velocity: { current: number };
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const progressRef = useRef(progress);
  const velocityRef = useRef(velocity);
  const [state, setState] = useState<'loading' | 'ready' | 'fallback'>('loading');

  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  useEffect(() => {
    velocityRef.current = velocity;
  }, [velocity]);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let supportsWebGL = false;
    try {
      const probe = document.createElement('canvas');
      supportsWebGL = Boolean(probe.getContext('webgl2') ?? probe.getContext('webgl'));
    } catch {
      supportsWebGL = false;
    }
    if (!supportsWebGL) {
      setState('fallback');
      return;
    }

    let handle: WorldHandle | null = null;
    let raf = 0;
    let disposed = false;
    let visible = !document.hidden;
    const staticMode = reducedMotion;
    let measureTimer = 0;
    let resizeTimer = 0;
    let bodyObserver: ResizeObserver | null = null;

    /** Static-mode painter: one frame at the hero camera, nothing animating. */
    const renderStatic = () => {
      handle?.update(0, 0, 0, 0, 0);
    };

    /* pointer parallax, normalized to the viewport */
    let pointerX = 0;
    let pointerY = 0;
    const onPointerMove = (event: PointerEvent) => {
      pointerX = (event.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      pointerY = (event.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };
    if (!staticMode) window.addEventListener('pointermove', onPointerMove, { passive: true });

    const measureStations = () => {
      if (!handle) return;
      const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-station]'));
      if (nodes.length < 2) return;
      const scrollRange = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const vh = window.innerHeight;
      const scrollY = window.scrollY ?? 0;
      let last = 0;
      const fractions: number[] = [];
      for (const el of nodes) {
        const rect = el.getBoundingClientRect();
        const center = rect.top + scrollY + rect.height / 2 - vh / 2;
        const fraction = Math.min(1, Math.max(0, center / scrollRange));
        last = Math.max(last, fraction);
        fractions.push(last);
      }
      if (fractions.length >= 2) handle.setStations(fractions);
    };

    const scheduleMeasure = () => {
      window.clearTimeout(measureTimer);
      measureTimer = window.setTimeout(measureStations, 90);
    };

    const onVisibility = () => {
      visible = !document.hidden;
      if (visible && !staticMode && !raf) raf = requestAnimationFrame(loop);
    };
    document.addEventListener('visibilitychange', onVisibility);

    const startedAt = performance.now();
    const loop = () => {
      raf = 0;
      if (disposed || !visible || !handle) return;
      handle.update(
        progressRef.current?.get() ?? 0,
        performance.now() - startedAt,
        velocityRef.current?.current ?? 0,
        pointerX,
        pointerY,
      );
      raf = requestAnimationFrame(loop);
    };

    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        handle?.resize();
        measureStations();
        if (staticMode) renderStatic();
      }, 120);
    };
    window.addEventListener('resize', onResize, { passive: true });

    void (async () => {
      const { createWorld } = await import('./world-scene');
      if (disposed || !host || !canvas) return;
      handle = createWorld(canvas, host);
      if (!handle) {
        setState('fallback');
        return;
      }
      setState('ready');
      measureStations();
      if (staticMode) renderStatic();
      /* layout settles after fonts and images; re-measure a few times */
      if (document.fonts?.ready) document.fonts.ready.then(() => { scheduleMeasure(); if (staticMode) renderStatic(); });
      window.setTimeout(() => { scheduleMeasure(); if (staticMode) renderStatic(); }, 450);
      window.setTimeout(() => { scheduleMeasure(); if (staticMode) renderStatic(); }, 1500);

      /* any change in document height (accordions, images) re-calibrates */
      bodyObserver = new ResizeObserver(scheduleMeasure);
      bodyObserver.observe(document.body);

      if (!staticMode && visible && !raf) raf = requestAnimationFrame(loop);
    })();

    return () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      window.clearTimeout(measureTimer);
      window.clearTimeout(resizeTimer);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      bodyObserver?.disconnect();
      handle?.dispose();
    };
  }, []);

  return (
    <div ref={hostRef} className="fixed inset-0 z-0" data-scene-state={state} aria-hidden>
      <canvas ref={canvasRef} className="block size-full" />
    </div>
  );
}
