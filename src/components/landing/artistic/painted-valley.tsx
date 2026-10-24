'use client';

import { motion, type MotionValue } from 'framer-motion';
import { cn } from '@/lib/utils';

type Parallax = {
  skyY: MotionValue<number>;
  farY: MotionValue<number>;
  midY: MotionValue<number>;
  lakeY: MotionValue<number>;
  meadowY: MotionValue<number>;
  shoreScale: MotionValue<number>;
};

/**
 * PaintedValley — hand-painted DUNA-style valley rendered in pure SVG + CSS.
 * Back-to-front layers: sky glow, clouds, far peaks, mid hills, lake + reflection,
 * meadows, white shore curve, flower field. All motion is driven by the parent's
 * scroll progress (parallax) + CSS drift — no images, no layout shift.
 */
export function PaintedValley({ p, className }: { p: Parallax; className?: string }) {
  return (
    <div className={cn('absolute inset-0 overflow-hidden', className)} aria-hidden>
      {/* ── Sky wash: peach → rose → pearl ── */}
      <motion.div style={{ y: p.skyY }} className="absolute inset-0">
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg,#FFE9CF 0%,#FFD9BE 22%,#FCC7B4 38%,#F3B7C2 52%,#E8D9E4 64%,#F6EDE4 74%,#FFFDF9 100%)',
          }}
        />
        {/* sun glow upper-left */}
        <div
          className="absolute left-[12%] top-[6%] h-[26rem] w-[26rem] rounded-full blur-3xl"
          style={{ background: 'radial-gradient(circle,rgba(255,244,214,.95),rgba(255,214,170,0) 65%)' }}
        />
        <div
          className="absolute right-[18%] top-[10%] h-[20rem] w-[30rem] rounded-full blur-3xl"
          style={{ background: 'radial-gradient(circle,rgba(255,190,180,.55),transparent 65%)' }}
        />
        {/* painterly cloud bands */}
        <div className="art-cloud art-cloud-a absolute left-[6%] top-[9%] h-16 w-72 rounded-full bg-white/70 blur-2xl" />
        <div className="art-cloud art-cloud-b absolute left-[38%] top-[5%] h-12 w-96 rounded-full bg-[#FFF6E8]/80 blur-2xl" />
        <div className="art-cloud art-cloud-c absolute right-[8%] top-[13%] h-14 w-80 rounded-full bg-white/60 blur-2xl" />
        <div className="art-cloud art-cloud-b absolute left-[24%] top-[20%] h-8 w-56 rounded-full bg-white/50 blur-xl" />
        {/* birds */}
        <svg className="absolute right-[12%] top-[7%] h-10 w-24 text-[#4A3F55]/70" viewBox="0 0 96 32" fill="none">
          <g className="art-bird" style={{ animationDelay: '0s' }}>
            <path d="M6 14c4-5 9-5 13 0M24 10c4-5 9-5 13 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </g>
          <g className="art-bird" style={{ animationDelay: '1.4s' }}>
            <path d="M52 20c3-4 7-4 10 0M66 16c3-4 7-4 10 0" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        </svg>
      </motion.div>

      {/* ── Far peaks: violet haze ── */}
      <motion.div style={{ y: p.farY }} className="absolute inset-x-0 top-[16%]">
        <svg viewBox="0 0 1440 340" className="h-[30vw] min-h-[220px] w-full" preserveAspectRatio="none">
          <defs>
            <linearGradient id="pv-far" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9B8AB5" />
              <stop offset="55%" stopColor="#7E6E9E" />
              <stop offset="100%" stopColor="#6E6494" />
            </linearGradient>
            <linearGradient id="pv-far2" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#B9A8C9" />
              <stop offset="100%" stopColor="#8A7BA8" />
            </linearGradient>
          </defs>
          {/* back ridge */}
          <path
            d="M0 210 L120 150 L210 175 L310 120 L420 170 L520 110 L640 165 L760 105 L880 170 L990 125 L1100 175 L1210 140 L1320 175 L1440 150 L1440 340 L0 340 Z"
            fill="url(#pv-far2)"
            opacity="0.75"
          />
          {/* main ridge with twin summits */}
          <path
            d="M0 240 L90 200 L170 215 L260 165 L360 205 L470 150 L560 195 L660 140 L780 200 L900 155 L1010 205 L1120 165 L1230 205 L1340 180 L1440 200 L1440 340 L0 340 Z"
            fill="url(#pv-far)"
          />
          {/* snow-light kisses */}
          <path d="M620 152 L660 140 L700 154 L680 162 L640 162 Z" fill="#E9DDF2" opacity="0.8" />
          <path d="M505 122 L520 110 L538 120 L528 128 L512 128 Z" fill="#EFE6F5" opacity="0.7" />
          {/* violet shadow wash on right face */}
          <path d="M660 140 L780 200 L720 210 L640 170 Z" fill="#5B4F7E" opacity="0.55" />
          <path d="M470 150 L560 195 L510 205 L440 165 Z" fill="#5B4F7E" opacity="0.4" />
        </svg>
      </motion.div>

      {/* ── Mid hills: golden olive ── */}
      <motion.div style={{ y: p.midY }} className="absolute inset-x-0 top-[34%]">
        <svg viewBox="0 0 1440 300" className="h-[26vw] min-h-[190px] w-full" preserveAspectRatio="none">
          <defs>
            <linearGradient id="pv-midL" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#B9A93F" />
              <stop offset="55%" stopColor="#CDB84A" />
              <stop offset="100%" stopColor="#A89A3C" />
            </linearGradient>
            <linearGradient id="pv-midR" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#A89A3C" />
              <stop offset="60%" stopColor="#C2B14B" />
              <stop offset="100%" stopColor="#8F8433" />
            </linearGradient>
            <linearGradient id="pv-grass" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9DBE4E" />
              <stop offset="100%" stopColor="#6FA03C" />
            </linearGradient>
          </defs>
          <path d="M0 120 C180 60 320 90 470 130 C600 165 700 150 840 120 C980 90 1150 100 1440 140 L1440 300 L0 300 Z" fill="url(#pv-midL)" />
          <path d="M0 170 C220 120 420 150 640 170 C860 190 1080 160 1440 190 L1440 300 L0 300 Z" fill="url(#pv-midR)" opacity="0.95" />
          {/* meadow fringe */}
          <path d="M0 215 C240 185 480 210 720 205 C960 200 1200 190 1440 215 L1440 300 L0 300 Z" fill="url(#pv-grass)" />
          {/* painterly strokes */}
          <g strokeLinecap="round" opacity="0.5">
            <path d="M120 160 C200 145 280 150 350 165" stroke="#8A7D2E" strokeWidth="3" fill="none" />
            <path d="M900 140 C980 130 1060 135 1140 150" stroke="#7C712B" strokeWidth="3" fill="none" />
            <path d="M500 185 C580 175 660 178 740 190" stroke="#7C712B" strokeWidth="2.5" fill="none" />
          </g>
        </svg>
      </motion.div>

      {/* ── Lake: mirror blush ── */}
      <motion.div style={{ y: p.lakeY }} className="absolute inset-x-0 top-[52%] bottom-[10%]">
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg,#F6CFC0 0%,#F8D9D2 18%,#FBE7E2 34%,#FDF1EC 48%,#FDF7F4 62%,#FFFFFF 100%)',
          }}
        />
        {/* mountain reflection */}
        <svg viewBox="0 0 1440 220" className="absolute inset-x-0 top-0 h-[46%] w-full opacity-40" preserveAspectRatio="none">
          <path d="M0 0 L90 40 L170 25 L260 75 L360 35 L470 90 L560 45 L660 100 L780 40 L900 85 L1010 35 L1120 75 L1230 35 L1340 60 L1440 40 L1440 0 L0 0 Z" fill="#8A7BA8" opacity="0.5" />
          <path d="M470 90 L560 45 L620 65 L520 105 Z" fill="#6E6494" opacity="0.6" />
          <path d="M660 100 L780 40 L840 62 L720 118 Z" fill="#6E6494" opacity="0.55" />
        </svg>
        {/* water shimmer bands */}
        <div className="art-shimmer absolute left-[8%] top-[30%] h-[3px] w-[30%] rounded-full bg-white/90 blur-[1px]" />
        <div className="art-shimmer absolute left-[52%] top-[44%] h-[2px] w-[22%] rounded-full bg-white/80 blur-[1px]" style={{ animationDelay: '1.2s' }} />
        <div className="art-shimmer absolute right-[10%] top-[26%] h-[2px] w-[18%] rounded-full bg-[#FFD9C9]/90 blur-[1px]" style={{ animationDelay: '2.1s' }} />
        <div className="art-shimmer absolute left-[30%] top-[58%] h-[2px] w-[40%] rounded-full bg-white/70 blur-[2px]" style={{ animationDelay: '0.6s' }} />
        {/* rosy sun path */}
        <div
          className="absolute left-1/2 top-[8%] h-[70%] w-[34%] -translate-x-1/2 blur-2xl"
          style={{ background: 'linear-gradient(180deg,rgba(255,200,175,.55),rgba(255,255,255,0) 80%)' }}
        />
      </motion.div>

      {/* ── Meadows left + right ── */}
      <motion.div style={{ y: p.meadowY }} className="absolute inset-x-0 bottom-0 top-[58%]">
        <svg viewBox="0 0 1440 420" className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
          <defs>
            <linearGradient id="pv-meadowL" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#7CB342" />
              <stop offset="45%" stopColor="#8CC152" />
              <stop offset="100%" stopColor="#5E8F2F" />
            </linearGradient>
            <linearGradient id="pv-meadowR" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#D9B64A" />
              <stop offset="40%" stopColor="#C9A93F" />
              <stop offset="100%" stopColor="#9A8629" />
            </linearGradient>
            <linearGradient id="pv-shore" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#FFF9F2" />
            </linearGradient>
          </defs>
          {/* right golden field */}
          <path d="M880 60 C1030 30 1200 45 1440 80 L1440 420 L820 420 C830 280 850 140 880 60 Z" fill="url(#pv-meadowR)" />
          {/* left green field */}
          <path d="M0 90 C160 55 330 70 470 110 C560 135 600 200 560 260 C520 330 420 380 340 420 L0 420 Z" fill="url(#pv-meadowL)" />
          {/* grass texture strokes */}
          <g strokeLinecap="round" opacity="0.55">
            {Array.from({ length: 26 }).map((_, i) => {
              const x = 20 + ((i * 53) % 420);
              const y = 150 + ((i * 97) % 220);
              return <path key={i} d={`M${x} ${y} q4 -14 8 0`} stroke={i % 3 === 0 ? '#4E7A28' : '#A8CE6A'} strokeWidth="2.4" fill="none" />;
            })}
            {Array.from({ length: 22 }).map((_, i) => {
              const x = 920 + ((i * 61) % 460);
              const y = 120 + ((i * 83) % 240);
              return <path key={`r-${i}`} d={`M${x} ${y} q4 -12 8 0`} stroke={i % 2 === 0 ? '#8A7524' : '#E8CE6A'} strokeWidth="2.2" fill="none" />;
            })}
          </g>
          {/* flower dots — deterministic, hydration-safe */}
          <g>
            {Array.from({ length: 42 }).map((_, i) => {
              const x = 12 + ((i * 137) % 430);
              const y = 140 + ((i * 211) % 240);
              const r = 2 + (i % 3);
              const fill = i % 4 === 0 ? '#FFFFFF' : i % 4 === 1 ? '#FFD3E2' : i % 4 === 2 ? '#FFE9F2' : '#FFF7E0';
              return <circle key={`f-${i}`} cx={x} cy={y} r={r} fill={fill} opacity="0.95" />;
            })}
            {Array.from({ length: 30 }).map((_, i) => {
              const x = 940 + ((i * 149) % 440);
              const y = 110 + ((i * 173) % 250);
              const r = 1.6 + (i % 3);
              const fill = i % 3 === 0 ? '#FFFBEA' : i % 3 === 1 ? '#FFE3C2' : '#FFFFFF';
              return <circle key={`fr-${i}`} cx={x} cy={y} r={r} fill={fill} opacity="0.9" />;
            })}
          </g>
          {/* white shore curve sweeping to center */}
          <motion.path
            d="M560 260 C620 240 700 235 770 250 C860 270 900 330 880 420 L340 420 C420 380 520 330 560 260 Z"
            fill="url(#pv-shore)"
            style={{ scale: p.shoreScale }}
          />
          {/* soft shore shadow */}
          <path d="M560 260 C620 240 700 235 770 250 C800 258 830 275 850 300 C820 285 780 272 730 268 C670 262 610 268 560 260 Z" fill="#F3D9C8" opacity="0.6" />
        </svg>
        {/* swaying foreground blades (CSS) */}
        <div className="absolute bottom-0 left-0 h-28 w-[38%]">
          {Array.from({ length: 14 }).map((_, i) => (
            <span
              key={i}
              className="art-blade absolute bottom-0 w-[3px] rounded-full bg-gradient-to-t from-[#3E6B22] to-[#9CCC65]"
              style={{
                left: `${4 + i * 7}%`,
                height: `${34 + ((i * 29) % 54)}px`,
                animationDelay: `${(i % 7) * 0.35}s`,
              }}
            />
          ))}
        </div>
        <div className="absolute bottom-0 right-0 h-24 w-[34%]">
          {Array.from({ length: 12 }).map((_, i) => (
            <span
              key={i}
              className="art-blade absolute bottom-0 w-[3px] rounded-full bg-gradient-to-t from-[#7A6420] to-[#E8CE6A]"
              style={{
                right: `${5 + i * 7.5}%`,
                height: `${28 + ((i * 31) % 48)}px`,
                animationDelay: `${(i % 6) * 0.4}s`,
              }}
            />
          ))}
        </div>
      </motion.div>

      {/* film grain + vignette for painterly finish */}
      <div className="art-grain pointer-events-none absolute inset-0 opacity-[0.5]" />
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: 'radial-gradient(ellipse at center,transparent 62%,rgba(120,70,60,.10) 100%)' }}
      />
    </div>
  );
}
