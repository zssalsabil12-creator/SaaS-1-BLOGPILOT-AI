'use client';

import { useEffect, useRef } from 'react';
import type { MotionValue } from 'framer-motion';
import { cn } from '@/lib/utils';

type Vec = { x: number; y: number; z: number };

const HUB_LABELS = ['DEMAND', 'SEO', 'GEO', 'CONTENT', 'LINKS', 'HARVEST'];
const HUB_INDEX = [12, 96, 210, 330, 470, 590];
const ARCS: Array<[number, number]> = [
  [0, 1], [0, 2], [1, 3], [2, 4], [3, 5], [4, 0], [5, 1], [2, 5],
];

/**
 * GrowthGlobe — a living dotted world in canvas 2D: fibonacci sphere,
 * golden hub cities, marching demand currents with travelling packets.
 * Scroll-linked spin, drag to turn, sleeps offscreen, still when
 * reduced-motion is requested. SSR renders only the framed stage.
 */
export function GrowthGlobe({
  progress,
  className,
}: {
  progress?: MotionValue<number>;
  className?: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const progressRef = useRef(progress);

  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* sphere points */
    const N = 700;
    const pts: Vec[] = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const th = golden * i;
      pts.push({ x: Math.cos(th) * r, y, z: Math.sin(th) * r });
    }
    const hubs: Vec[] = HUB_INDEX.map((i) => pts[i % N]);

    let w = 0;
    let h = 0;
    let dpr = 1;
    let raf = 0;
    let running = true;
    let rotY = 0.6;
    let dragY = 0;
    let dragging = false;
    let lastX = 0;
    let cx = 0;
    let cy = 0;
    let R = 0;

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.max(1, Math.floor(rect.width));
      h = Math.max(1, Math.floor(rect.height));
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      cx = w / 2;
      cy = h / 2;
      R = Math.min(w, h) * 0.36;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    const project = (v: Vec, ry: number): { x: number; y: number; z: number } => {
      const cosY = Math.cos(ry);
      const sinY = Math.sin(ry);
      const x1 = v.x * cosY + v.z * sinY;
      const z1 = -v.x * sinY + v.z * cosY;
      const tilt = 0.42;
      const y1 = v.y * Math.cos(tilt) - z1 * Math.sin(tilt);
      const z2 = v.y * Math.sin(tilt) + z1 * Math.cos(tilt);
      return { x: cx + x1 * R, y: cy + y1 * R, z: z2 };
    };

    const arcPoint = (a: Vec, b: Vec, t: number): Vec => {
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const mz = (a.z + b.z) / 2;
      const len = Math.hypot(mx, my, mz) || 1;
      const lift = 1.42;
      const cxp = (mx / len) * lift;
      const cyp = (my / len) * lift;
      const czp = (mz / len) * lift;
      const u = 1 - t;
      return {
        x: u * u * a.x + 2 * u * t * cxp + t * t * b.x,
        y: u * u * a.y + 2 * u * t * cyp + t * t * b.y,
        z: u * u * a.z + 2 * u * t * czp + t * t * b.z,
      };
    };

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      wrap.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      dragY = dx * 0.005;
      rotY += dragY;
    };
    const onUp = () => {
      dragging = false;
    };
    wrap.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const io = new IntersectionObserver(
      (entries) => {
        running = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 },
    );
    io.observe(wrap);

    const draw = (time: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const scrollSpin = progressRef.current ? progressRef.current.get() * Math.PI * 1.6 : 0;
      const ry = rotY + scrollSpin;

      /* halo */
      const halo = ctx.createRadialGradient(cx, cy, R * 0.4, cx, cy, R * 1.7);
      halo.addColorStop(0, 'rgba(45,212,191,0.10)');
      halo.addColorStop(0.6, 'rgba(45,212,191,0.04)');
      halo.addColorStop(1, 'rgba(45,212,191,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);

      /* graticule */
      ctx.strokeStyle = 'rgba(148,163,184,0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(cx, cy, R, R * Math.sin(0.42), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy, R * 0.62, R * 0.62 * Math.sin(0.42) + R * 0.62, 0, 0, Math.PI * 2);
      ctx.stroke();

      /* ocean of dots */
      for (const v of pts) {
        const q = project(v, ry);
        const depth = (q.z + 1) / 2;
        const a = 0.06 + 0.75 * Math.pow(depth, 1.6);
        const s = 0.5 + 1.3 * depth;
        ctx.fillStyle = depth > 0.5 ? `rgba(94,234,212,${a.toFixed(3)})` : `rgba(148,163,184,${(a * 0.8).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(q.x, q.y, s, 0, Math.PI * 2);
        ctx.fill();
      }

      /* demand currents */
      ctx.lineWidth = 1.2;
      for (const [ai, bi] of ARCS) {
        const a = hubs[ai];
        const b = hubs[bi];
        const steps = 42;
        let prev: { x: number; y: number; z: number } | null = null;
        ctx.strokeStyle = 'rgba(94,234,212,0.42)';
        ctx.setLineDash([5, 7]);
        ctx.lineDashOffset = -(time * 0.02);
        ctx.beginPath();
        for (let s = 0; s <= steps; s++) {
          const q = project(arcPoint(a, b, s / steps), ry);
          if (q.z < -0.12) {
            prev = null;
            continue;
          }
          if (prev) {
            ctx.moveTo(prev.x, prev.y);
            ctx.lineTo(q.x, q.y);
          }
          prev = q;
        }
        ctx.stroke();
        ctx.setLineDash([]);
        /* travelling packets */
        for (let k = 0; k < 2; k++) {
          const t = (time * 0.00012 * (1 + (ai + bi) * 0.06) + k * 0.5 + ai * 0.13) % 1;
          const q = project(arcPoint(a, b, t), ry);
          if (q.z < -0.05) continue;
          ctx.fillStyle = 'rgba(234,201,135,0.95)';
          ctx.beginPath();
          ctx.arc(q.x, q.y, 2.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(234,201,135,0.25)';
          ctx.beginPath();
          ctx.arc(q.x, q.y, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      /* hub cities */
      ctx.textAlign = 'left';
      hubs.forEach((hub, i) => {
        const q = project(hub, ry);
        if (q.z < -0.2) return;
        const pulse = ((time * 0.0006 + i * 0.23) % 1 + 1) % 1;
        ctx.strokeStyle = `rgba(234,201,135,${(0.55 * (1 - pulse)).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(q.x, q.y, 4 + pulse * 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#EAC987';
        ctx.beginPath();
        ctx.arc(q.x, q.y, 3, 0, Math.PI * 2);
        ctx.fill();
        if (q.z > 0.25) {
          ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
          ctx.fillStyle = 'rgba(242,236,221,0.85)';
          ctx.fillText(HUB_LABELS[i], q.x + 9, q.y + 3);
        }
      });
    };

    if (reduced) {
      draw(1200);
    } else {
      const loop = (time: number) => {
        if (running) {
          if (!dragging) {
            rotY += 0.0016 + dragY;
            dragY *= 0.95;
          }
          draw(time);
        }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      wrap.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  return (
    <div ref={wrapRef} className={cn('relative h-full w-full cursor-grab touch-pan-y active:cursor-grabbing', className)}>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-label="Rotating 3D map of live search demand currents" role="img" />
    </div>
  );
}
