'use client';

import { useEffect, useRef, useState } from 'react';
import type { MotionValue } from 'framer-motion';
import type { HeroFieldHandle } from './hero-webgl';

/**
 * HeroField — the single WebGL surface of the landing page.
 *
 * SSR emits a static, crawlable div and no canvas pixels: the server-rendered
 * hero still shows the painted valley artwork, and this layer composits on top
 * of it once the bundle resolves. `prefers-reduced-motion` and a missing WebGL
 * context both leave the artwork exactly as it was.
 *
 * `progress` is read through `.get()` inside the scene's own frame callback
 * rather than through React state, so scroll never triggers a re-render.
 */
export function HeroField({
  progress,
  velocity,
  className,
}: {
  progress?: MotionValue<number>;
  /** Normalized scroll velocity ref shared by the SmoothScrollProvider ticker. */
  velocity?: { current: number };
  className?: string;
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

    // Reduced motion: never create the scene — the painted valley artwork
    // underneath stays exactly as the server rendered it.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setState('fallback');
      return;
    }

    let handle: HeroFieldHandle | null = null;
    let raf = 0;
    let disposed = false;
    let onScreen = true;
    let startedAt = performance.now();
    let removeResizeListener: (() => void) | undefined;

    const supportsWebGL = (() => {
      try {
        const probe = document.createElement('canvas');
        return Boolean(probe.getContext('webgl2') ?? probe.getContext('webgl'));
      } catch {
        return false;
      }
    })();

    if (!supportsWebGL) {
      setState('fallback');
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        onScreen = entries[0]?.isIntersecting ?? true;
        if (onScreen && !raf) {
          raf = requestAnimationFrame(loop);
        } else if (!onScreen && raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      },
      { threshold: 0 },
    );
    io.observe(host);

    const loop = () => {
      raf = 0;
      if (disposed || !onScreen || !handle) return;
      handle.update(
        progressRef.current?.get() ?? 0,
        performance.now() - startedAt,
        velocityRef.current?.current ?? 0,
      );
      raf = requestAnimationFrame(loop);
    };

    void (async () => {
      const { createHeroField } = await import('./hero-webgl');
      if (disposed) return;
      handle = createHeroField(canvas, host);
      if (!handle) {
        setState('fallback');
        return;
      }
      setState('ready');
      const onResize = () => handle?.resize();
      window.addEventListener('resize', onResize, { passive: true });
      removeResizeListener = () => window.removeEventListener('resize', onResize);
      if (onScreen) raf = requestAnimationFrame(loop);
    })();

    return () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      removeResizeListener?.();
      handle?.dispose();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className={className}
      data-scene-state={state}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="block size-full" />
    </div>
  );
}
