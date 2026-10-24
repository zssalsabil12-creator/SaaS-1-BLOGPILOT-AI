'use client';

import Image from 'next/image';
import { motion, type MotionValue } from 'framer-motion';
import { cn } from '@/lib/utils';

export type NightParallax = {
  skyY: MotionValue<number>;
  starsY: MotionValue<number>;
  milkyY: MotionValue<number>;
  auroraY: MotionValue<number>;
  mtnY: MotionValue<number>;
  shoreY: MotionValue<number>;
  lakeY: MotionValue<number>;
};

const stars = Array.from({ length: 72 }, (_, i) => ({
  left: (i * 37.17) % 100,
  top: 4 + ((i * 19.31) % 49),
  size: i % 13 === 0 ? 2 : i % 4 === 0 ? 1.4 : 0.8,
  delay: (i * 0.37) % 6,
}));

export function NightLake({ p, className }: { p: NightParallax; className?: string }) {
  return (
    <div className={cn('absolute inset-0 overflow-hidden bg-[#061423]', className)} aria-hidden>
      <motion.div
        style={{ y: p.skyY, scale: 1.055 }}
        className="absolute -inset-[4%] will-change-transform"
      >
        <Image
          src="/artistic/blogpilot-hero-webp.webp"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-center sm:object-center"
        />
      </motion.div>

      <motion.div
        style={{ y: p.auroraY }}
        className="pointer-events-none absolute -inset-[8%] opacity-45 mix-blend-screen will-change-transform"
      >
        <div className="absolute left-[26%] top-[-20%] h-[75%] w-[34%] rotate-[10deg] rounded-[50%] bg-[radial-gradient(ellipse_at_center,rgba(99,236,201,.22),rgba(47,175,169,.08)_42%,transparent_72%)] blur-3xl" />
        <div className="absolute left-[45%] top-[-15%] h-[70%] w-[30%] -rotate-[9deg] rounded-[50%] bg-[radial-gradient(ellipse_at_center,rgba(155,238,210,.16),transparent_68%)] blur-3xl" />
      </motion.div>

      <motion.div
        style={{ y: p.milkyY }}
        className="pointer-events-none absolute inset-0 will-change-transform"
      >
        {stars.map((star, i) => (
          <span
            key={i}
            className="night-tw absolute rounded-full bg-[#FFF8DC]"
            style={{
              left: `${star.left}%`,
              top: `${star.top}%`,
              width: star.size,
              height: star.size,
              animationDelay: `${star.delay}s`,
            }}
          />
        ))}

        <span className="night-meteor night-meteor-1" />
        <span className="night-meteor night-meteor-2" />
        <span className="night-meteor night-meteor-3" />
      </motion.div>

      <motion.div
        style={{ y: p.lakeY }}
        className="pointer-events-none absolute inset-x-0 bottom-[-8%] h-[45%] opacity-35 mix-blend-screen will-change-transform"
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_54%_22%,rgba(255,225,153,.18),transparent_17%),linear-gradient(180deg,transparent,rgba(61,201,184,.09)_42%,rgba(4,22,35,.18))]" />
        <div className="bp-lake-shimmer absolute inset-x-[18%] bottom-[12%] h-[34%]" />
      </motion.div>

      <div className="night-canvas pointer-events-none absolute inset-0" />
      <div className="night-grain pointer-events-none absolute inset-0 opacity-[0.72]" />

      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(2,8,20,.12)_0%,transparent_28%,rgba(2,8,20,.04)_62%,rgba(2,8,20,.62)_100%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_42%,rgba(1,7,17,.42)_100%)]" />
    </div>
  );
}
