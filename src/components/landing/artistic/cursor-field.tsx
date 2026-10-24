'use client';

import { useEffect, useRef } from 'react';
import styles from './landing-artistic.module.css';

/**
 * CursorField — the landing page's bespoke cursor and magnetic buttons.
 *
 * Both behaviours live on native DOM style writes inside pointer listeners:
 * the ring trails the pointer through a CSS transform transition (cheap,
 * compositor-only) and magnetic targets are pulled through their own CSS
 * `translate` property, which composes with the hover `transform` instead of
 * fighting it. No requestAnimationFrame is started — the page's single clock
 * rule stays intact.
 *
 * Activation is progressive: nothing is hidden or moved until a fine pointer
 * actually enters the page, and reduced-motion users keep the native cursor
 * untouched. The layer is `aria-hidden` and `pointer-events: none` — it is
 * purely decorative.
 */
export function CursorField() {
  const layerRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLSpanElement>(null);
  const dotRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const root = document.documentElement;
    let magneticEl: HTMLElement | null = null;
    let started = false;

    const place = (x: number, y: number) => {
      const t = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
      if (ringRef.current) ringRef.current.style.transform = t;
      if (dotRef.current) dotRef.current.style.transform = t;
    };

    const clearMagnetic = () => {
      if (magneticEl) magneticEl.style.translate = '';
      magneticEl = null;
    };

    const onMove = (event: PointerEvent) => {
      if (!started) {
        started = true;
        root.dataset.bpCursor = '1';
        // First placement must not animate from the top-left corner: freeze
        // the trail transition, jump to the pointer, flush, then re-arm it.
        if (ringRef.current) ringRef.current.style.transition = 'none';
        if (dotRef.current) dotRef.current.style.transition = 'none';
        place(event.clientX, event.clientY);
        if (ringRef.current) void ringRef.current.offsetWidth;
        if (ringRef.current) ringRef.current.style.transition = '';
        if (dotRef.current) dotRef.current.style.transition = '';
      } else {
        place(event.clientX, event.clientY);
      }

      const target = (event.target instanceof Element
        ? event.target.closest<HTMLElement>('[data-magnetic]')
        : null) as HTMLElement | null;
      if (target !== magneticEl) {
        clearMagnetic();
        magneticEl = target;
      }
      if (magneticEl) {
        const rect = magneticEl.getBoundingClientRect();
        const dx = (event.clientX - (rect.left + rect.width / 2)) * 0.3;
        const dy = (event.clientY - (rect.top + rect.height / 2)) * 0.3;
        magneticEl.style.translate = `${dx.toFixed(1)}px ${dy.toFixed(1)}px`;
      }
    };

    const onOver = (event: PointerEvent) => {
      if (!layerRef.current) return;
      const interactive = event.target instanceof Element
        && event.target.closest('a, button, [role="button"], [data-magnetic]') !== null;
      layerRef.current.dataset.state = interactive ? 'link' : '';
    };

    const onDown = () => {
      if (layerRef.current) layerRef.current.dataset.pressed = '1';
    };
    const onUp = () => {
      if (layerRef.current) delete layerRef.current.dataset.pressed;
    };
    const onScroll = () => clearMagnetic();

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerover', onOver, { passive: true });
    document.addEventListener('pointerdown', onDown, { passive: true });
    document.addEventListener('pointerup', onUp, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('pointerup', onUp);
      window.removeEventListener('scroll', onScroll);
      clearMagnetic();
      delete root.dataset.bpCursor;
    };
  }, []);

  return (
    <div ref={layerRef} className={styles.cursorLayer} aria-hidden="true">
      <span ref={ringRef} className={styles.cursorRing} />
      <span ref={dotRef} className={styles.cursorDot} />
    </div>
  );
}
