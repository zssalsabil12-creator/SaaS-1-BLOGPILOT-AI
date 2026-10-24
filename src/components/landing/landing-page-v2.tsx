'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { MotionConfig, motion, useScroll, useSpring, useTransform } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Check,
  FileText,
  Gauge,
  Globe2,
  Layers3,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import { ALL_TOOLS } from '@/lib/free-tools/tool-registry';

const fade = {
  initial: { opacity: 0, y: 22 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-80px' },
  transition: { duration: 0.6, ease: 'easeOut' as const },
};

const featuredTools = [
  'seo-page-audit',
  'keyword-gap-analyzer',
  'geo-audit',
  'page-speed-checker',
  'ai-entity-graph',
  'internal-link-finder',
].map((slug) => ALL_TOOLS.find((tool) => tool.slug === slug))
  .filter((tool): tool is (typeof ALL_TOOLS)[number] => Boolean(tool));

function ProductWindow() {
  return (
    <div className="relative mx-auto mt-14 max-w-6xl">
      <div className="absolute -left-14 top-20 hidden w-44 rounded-2xl border border-white/70 bg-white/90 p-3 shadow-2xl shadow-cyan-950/10 backdrop-blur lg:block">
        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          Example signal
        </div>
        <p className="mt-2 text-sm font-semibold text-slate-900">12 new opportunities</p>
        <p className="mt-1 text-[11px] leading-5 text-slate-500">Fresh keyword gaps discovered across connected sites</p>
      </div>
      <div className="absolute -right-14 bottom-24 hidden w-44 rounded-2xl border border-white/70 bg-white/90 p-3 shadow-2xl shadow-cyan-950/10 backdrop-blur lg:block">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">SEO health</span>
          <span className="text-sm font-black text-cyan-600">94</span>
        </div>
        <div className="mt-3 h-1.5 rounded-full bg-slate-100">
          <div className="h-full w-[94%] rounded-full bg-gradient-to-r from-cyan-500 to-blue-600" />
        </div>
        <p className="mt-2 text-[11px] text-slate-500">Ready for review</p>
      </div>

      <div className="overflow-hidden rounded-[28px] border border-slate-200 bg-white/95 shadow-[0_35px_100px_-45px_rgba(15,23,42,0.5)] ring-1 ring-white/80 dark:border-slate-700 dark:bg-slate-950/90">
        <div className="flex items-center gap-3 border-b border-slate-200 bg-slate-50/90 px-5 py-3 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex gap-1.5" aria-hidden>
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
          </div>
          <div className="mx-auto hidden rounded-lg border border-slate-200 bg-white px-4 py-1.5 font-mono text-[10px] text-slate-400 sm:block dark:border-slate-700 dark:bg-slate-900">
            app.blogpilot.ai / command-center
          </div>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
            Demo
          </span>
        </div>

        <div className="grid md:grid-cols-[190px_minmax(0,1fr)_250px]">
          <aside className="hidden border-r border-slate-200 bg-slate-50/60 p-4 md:block dark:border-slate-800 dark:bg-slate-900/50">
            <p className="px-2 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">Workspace</p>
            <div className="mt-3 space-y-1.5">
              {['Overview', 'Opportunities', 'Content', 'AI visibility', 'Analytics'].map((item, index) => (
                <div key={item} className={index === 1 ? 'rounded-xl bg-slate-950 px-3 py-2.5 text-xs font-semibold text-white dark:bg-white dark:text-slate-950' : 'rounded-xl px-3 py-2.5 text-xs font-medium text-slate-500'}>
                  {item}
                </div>
              ))}
            </div>
            <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">Connected sites</p>
              <p className="mt-1 text-xl font-black text-slate-900 dark:text-white">7</p>
              <p className="text-[11px] text-slate-400">actively monitored</p>
            </div>
          </aside>

          <main className="min-w-0 p-5 sm:p-7 lg:p-9">
            <div className="flex flex-col gap-5 border-b border-slate-200 pb-7 sm:flex-row sm:items-end sm:justify-between dark:border-slate-800">
              <div>
                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-cyan-600">
                  <Sparkles className="h-3.5 w-3.5" />
                  Opportunity engine
                </div>
                <h3 className="mt-2 text-2xl font-black tracking-tight text-slate-950 sm:text-3xl dark:text-white">
                  The next moves are already mapped
                </h3>
                <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">
                  Evidence-backed SEO opportunities ranked by impact, confidence, and effort
                </p>
              </div>
              <button className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white dark:bg-white dark:text-slate-950">
                Run analysis <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-7 grid gap-4 sm:grid-cols-3">
              {[
                { value: '24', label: 'opportunities', icon: Target },
                { value: '18', label: 'content gaps', icon: Search },
                { value: '94', label: 'site health', icon: Gauge },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div key={stat.label} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60">
                    <Icon className="h-4 w-4 text-cyan-500" />
                    <p className="mt-4 text-3xl font-black tracking-tight text-slate-950 dark:text-white">{stat.value}</p>
                    <p className="mt-1 text-xs text-slate-500">{stat.label}</p>
                  </div>
                );
              })}
            </div>

            <div className="mt-7 space-y-3">
              {[
                ['Refresh “best affiliate SEO tools”', 'High intent · 4 competitor gaps · 12 min'],
                ['Add supporting sources to comparison page', 'AI visibility · 3 citation gaps · 8 min'],
                ['Repair orphan cluster around “SEO audit”', 'Internal linking · 17 target pages · 15 min'],
              ].map(([title, note], index) => (
                <div key={title} className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-xs font-bold text-slate-500 dark:bg-slate-900">{index + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{title}</p>
                    <p className="mt-1 text-[11px] text-slate-500">{note}</p>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-slate-300" />
                </div>
              ))}
            </div>
          </main>

          <aside className="border-t border-slate-200 bg-slate-50/70 p-5 md:border-l md:border-t-0 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">Publishing readiness</p>
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Article score</p>
                  <p className="mt-1 text-4xl font-black tracking-tight text-slate-950 dark:text-white">94</p>
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">Ready</span>
              </div>
              <div className="mt-4 h-2 rounded-full bg-slate-100 dark:bg-slate-800">
                <div className="h-full w-[94%] rounded-full bg-gradient-to-r from-cyan-500 to-blue-600" />
              </div>
            </div>
            <div className="mt-4 space-y-2.5">
              {['Title & metadata', 'Search intent', 'Source coverage', 'Internal links'].map((item) => (
                <div key={item} className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  {item}
                </div>
              ))}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}


function GrowthAtlas() {
  const sectionRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });
  const rotateX = useSpring(useTransform(scrollYProgress, [0, 0.5, 1], [7, 0, -5]), {
    stiffness: 110,
    damping: 24,
    mass: 0.7,
  });
  const rotateY = useSpring(useTransform(scrollYProgress, [0, 0.5, 1], [-5, 0, 5]), {
    stiffness: 110,
    damping: 24,
    mass: 0.7,
  });
  const mapY = useSpring(useTransform(scrollYProgress, [0, 1], [34, -34]), {
    stiffness: 80,
    damping: 24,
    mass: 0.7,
  });
  const signalY = useTransform(scrollYProgress, [0, 1], [10, -14]);
  const systemY = useTransform(scrollYProgress, [0, 1], [-10, 16]);

  const nodes = [
    { x: 134, y: 170, label: 'Demand', color: '#9FC4B0' },
    { x: 278, y: 112, label: 'Keywords', color: '#2F6B4C' },
    { x: 460, y: 178, label: 'Content', color: '#9FC4B0' },
    { x: 635, y: 112, label: 'Entities', color: '#E5C99A' },
    { x: 792, y: 185, label: 'AI visibility', color: '#2F6B4C' },
    { x: 706, y: 372, label: 'Authority', color: '#2F6B4C' },
    { x: 505, y: 418, label: 'Performance', color: '#9FC4B0' },
    { x: 312, y: 358, label: 'Refresh', color: '#E5C99A' },
  ];

  return (
    <section
      ref={sectionRef}
      id="atlas"
      className="relative overflow-hidden border-y border-slate-200 bg-[#111614] py-28 text-white dark:border-white/10"
    >
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-[-10rem] h-[34rem] w-[70rem] -translate-x-1/2 bg-[radial-gradient(circle,rgba(79,70,229,.22),transparent_66%)]" />
        <div className="absolute -left-32 bottom-[-8rem] h-[26rem] w-[26rem] rounded-full bg-cyan-400/10 blur-[120px]" />
        <div className="absolute -right-24 top-1/4 h-[28rem] w-[28rem] rounded-full bg-fuchsia-500/10 blur-[130px]" />
      </div>

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-16 lg:grid-cols-[0.72fr_1.28fr] lg:items-center">
          <motion.div {...fade}>
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.22em] text-cyan-300">
              <span className="h-2 w-2 rounded-full bg-gradient-to-r from-cyan-300 via-indigo-400 to-fuchsia-400 shadow-[0_0_18px_rgba(34,211,238,.8)]" />
              Growth Atlas
            </p>
            <h2 className="mt-5 text-4xl font-black tracking-[-0.05em] sm:text-5xl lg:text-6xl">
              See the whole search landscape, not a pile of disconnected charts
            </h2>
            <p className="mt-6 max-w-xl text-base leading-8 text-slate-300">
              BlogPilot turns demand, content, entities, AI visibility and performance into one living map. Scroll through the terrain and watch the signals connect
            </p>

            <div className="mt-8 grid max-w-md grid-cols-2 gap-3">
              {[
                ['01', 'Discover', 'Demand signals'],
                ['02', 'Build', 'Content systems'],
                ['03', 'Amplify', 'Entities + links'],
                ['04', 'Learn', 'Performance loops'],
              ].map(([step, title, note]) => (
                <div key={step} className="rounded-2xl border border-white/10 bg-white/[0.045] p-4 backdrop-blur-xl">
                  <p className="text-[10px] font-black tracking-[0.18em] text-cyan-300">{step}</p>
                  <p className="mt-2 text-sm font-bold text-white">{title}</p>
                  <p className="mt-1 text-[11px] leading-5 text-slate-400">{note}</p>
                </div>
              ))}
            </div>
          </motion.div>

          <div className="[perspective:1400px]">
            <motion.div
              style={{ rotateX, rotateY, y: mapY }}
              className="relative [transform-style:preserve-3d]"
            >
              <div className="absolute -inset-10 rounded-[44px] bg-[radial-gradient(circle_at_center,rgba(99,102,241,.18),transparent_62%)] blur-2xl" />
              <div className="relative overflow-hidden rounded-[34px] border border-white/10 bg-[#111614]/90 p-3 shadow-[0_45px_120px_-48px_rgba(34,211,238,.45)] ring-1 ring-white/5 backdrop-blur-2xl sm:p-4">
                <div className="relative overflow-hidden rounded-[28px] border border-white/10 bg-[#111614]">
                  <div className="absolute inset-0 opacity-60 [background-image:linear-gradient(to_right,rgba(129,140,248,.07)_1px,transparent_1px),linear-gradient(to_bottom,rgba(129,140,248,.07)_1px,transparent_1px)] [background-size:42px_42px]" />
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_48%_48%,rgba(34,211,238,.09),transparent_42%)]" />
                  <div className="relative aspect-[1.18] min-h-[440px] sm:min-h-[520px]">
                    <svg viewBox="0 0 930 520" className="absolute inset-0 h-full w-full" role="img" aria-label="Animated map of BlogPilot growth signals">
                      <defs>
                        <linearGradient id="atlas-line" x1="0%" y1="0%" x2="100%" y2="100%">
                          <stop offset="0%" stopColor="#9FC4B0" />
                          <stop offset="52%" stopColor="#2F6B4C" />
                          <stop offset="100%" stopColor="#E5C99A" />
                        </linearGradient>
                        <radialGradient id="atlas-island" cx="50%" cy="50%" r="70%">
                          <stop offset="0%" stopColor="#111614" />
                          <stop offset="100%" stopColor="#111614" />
                        </radialGradient>
                        <filter id="atlas-glow">
                          <feGaussianBlur stdDeviation="5" result="blur" />
                          <feMerge>
                            <feMergeNode in="blur" />
                            <feMergeNode in="SourceGraphic" />
                          </feMerge>
                        </filter>
                      </defs>

                      <path d="M82 278C150 188 225 132 319 145C396 156 420 93 509 116C607 142 641 235 734 205C807 182 847 228 879 282" fill="none" stroke="rgba(148,163,184,.09)" strokeWidth="34" strokeLinecap="round" />
                      <path d="M108 368C196 331 207 271 289 248C376 224 408 313 486 311C578 308 613 241 702 273C776 300 808 363 846 388" fill="none" stroke="rgba(99,102,241,.09)" strokeWidth="46" strokeLinecap="round" />

                      <motion.path
                        d="M134 170C216 136 270 123 278 112C358 96 400 148 460 178C535 211 557 145 635 112C699 114 742 153 792 185"
                        fill="none"
                        stroke="url(#atlas-line)"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeDasharray="10 12"
                        animate={{ strokeDashoffset: [0, -88] }}
                        transition={{ repeat: Infinity, duration: 5, ease: 'linear' }}
                        filter="url(#atlas-glow)"
                      />
                      <motion.path
                        d="M792 185C770 268 734 323 706 372C650 422 558 445 505 418C433 401 382 373 312 358C259 332 205 262 134 170"
                        fill="none"
                        stroke="rgba(103,232,249,.65)"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeDasharray="7 15"
                        animate={{ strokeDashoffset: [0, 96] }}
                        transition={{ repeat: Infinity, duration: 6.5, ease: 'linear' }}
                      />
                      <motion.path d="M278 112C302 208 364 256 460 178" fill="none" stroke="rgba(167,139,250,.42)" strokeWidth="2" strokeDasharray="4 12" animate={{ opacity: [0.2, 0.8, 0.2] }} transition={{ repeat: Infinity, duration: 3.2 }} />
                      <motion.path d="M460 178C515 285 615 314 706 372" fill="none" stroke="rgba(232,121,249,.36)" strokeWidth="2" strokeDasharray="4 12" animate={{ opacity: [0.18, 0.7, 0.18] }} transition={{ repeat: Infinity, duration: 3.8, delay: 0.5 }} />

                      {[
                        'M96 128C127 98 175 88 215 104L248 128L227 164L188 178L145 164L112 184L86 160Z',
                        'M338 90L386 74L429 94L419 127L380 144L337 131L319 111Z',
                        'M538 78L592 66L632 89L618 125L571 143L533 117Z',
                        'M745 97L804 84L846 112L830 150L785 165L740 142Z',
                        'M382 279L420 253L471 262L495 298L465 330L414 327L377 305Z',
                        'M592 359L639 331L686 343L715 382L693 418L642 430L604 401Z',
                        'M194 316L244 297L285 317L292 354L257 382L211 369L184 341Z',
                      ].map((d, index) => (
                        <motion.path
                          key={d}
                          d={d}
                          fill="url(#atlas-island)"
                          stroke="rgba(148,163,184,.18)"
                          strokeWidth="1.2"
                          animate={{ y: [0, index % 2 === 0 ? -5 : 5, 0], opacity: [0.86, 1, 0.86] }}
                          transition={{ repeat: Infinity, duration: 5.5 + index * 0.25, ease: 'easeInOut', delay: index * 0.15 }}
                        />
                      ))}

                      {nodes.map((node, index) => (
                        <g key={node.label}>
                          <motion.circle cx={node.x} cy={node.y} r="18" fill={node.color} opacity="0.08" animate={{ r: [16, 28, 16], opacity: [0.08, 0.18, 0.08] }} transition={{ repeat: Infinity, duration: 3.4 + index * 0.15, delay: index * 0.17 }} />
                          <motion.circle cx={node.x} cy={node.y} r="5.5" fill={node.color} filter="url(#atlas-glow)" animate={{ scale: [0.84, 1.15, 0.84] }} transition={{ repeat: Infinity, duration: 2.3 + index * 0.12, delay: index * 0.12 }} />
                          <text x={node.x + 11} y={node.y - 10} fill="rgba(226,232,240,.72)" fontSize="10" fontWeight="700">{node.label}</text>
                        </g>
                      ))}

                      <motion.circle
                        cx="460"
                        cy="178"
                        r="12"
                        fill="none"
                        stroke="#ffffff"
                        strokeOpacity="0.55"
                        strokeWidth="1"
                        animate={{ r: [10, 42, 10], opacity: [0.72, 0, 0.72] }}
                        transition={{ repeat: Infinity, duration: 3.2, ease: 'easeOut' }}
                      />
                    </svg>

                    <motion.div
                      style={{ y: signalY }}
                      className="absolute left-5 top-5 rounded-2xl border border-cyan-300/20 bg-slate-950/65 px-4 py-3 shadow-[0_16px_40px_-24px_rgba(34,211,238,.8)] backdrop-blur-xl"
                    >
                      <p className="text-[10px] font-black uppercase tracking-[0.18em] text-cyan-300">Example signal</p>
                      <p className="mt-1 text-sm font-bold text-white">+18 connected opportunities</p>
                    </motion.div>

                    <motion.div
                      style={{ y: systemY }}
                      className="absolute bottom-5 right-5 rounded-2xl border border-fuchsia-300/20 bg-slate-950/65 px-4 py-3 shadow-[0_16px_40px_-24px_rgba(217,70,239,.7)] backdrop-blur-xl"
                    >
                      <p className="text-[10px] font-black uppercase tracking-[0.18em] text-fuchsia-300">System state</p>
                      <p className="mt-1 text-sm font-bold text-white">Signals are connected</p>
                    </motion.div>

                    <div className="absolute bottom-5 left-5 hidden items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-[10px] font-semibold text-slate-300 backdrop-blur-md sm:flex">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,.9)]" />
                      Scroll-linked motion
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function LandingPageV2() {
  return (
    <MotionConfig reducedMotion="user">
    <div className="relative min-h-screen overflow-x-clip bg-[#FFFFFF] text-slate-950 dark:bg-[#111614] dark:text-white">
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute left-1/2 top-[-6rem] h-[46rem] w-[88rem] -translate-x-1/2 bg-[radial-gradient(circle_at_center,rgba(99,102,241,0.20),transparent_62%)]" />
        <div className="absolute left-[8%] top-[34rem] h-96 w-96 rounded-full bg-cyan-400/10 blur-3xl dark:bg-cyan-400/12" />
        <div className="absolute right-[4%] top-[48rem] h-[30rem] w-[30rem] rounded-full bg-fuchsia-500/10 blur-3xl dark:bg-fuchsia-400/10" />
        <div className="absolute inset-x-0 top-0 h-[70rem] opacity-80 [background-image:linear-gradient(to_right,rgba(79,70,229,0.055)_1px,transparent_1px),linear-gradient(to_bottom,rgba(79,70,229,0.055)_1px,transparent_1px)] [background-size:56px_56px] dark:opacity-30" />
      </div>

      <div>
        <section className="relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-[38rem] bg-[radial-gradient(ellipse_at_top,rgba(34,211,238,0.08),transparent_62%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(34,211,238,0.08),transparent_62%)]" />
          <div className="relative mx-auto max-w-7xl px-4 pb-8 pt-20 text-center sm:px-6 sm:pt-24 lg:px-8 lg:pt-28">
            <motion.div {...fade} className="mx-auto inline-flex items-center gap-2 rounded-full border border-indigo-200/90 bg-white/85 px-4 py-2 text-xs font-semibold text-slate-700 shadow-[0_10px_35px_-24px_rgba(99,102,241,.65)] backdrop-blur dark:border-indigo-800/60 dark:bg-slate-900/85 dark:text-slate-200">
              <span className="h-2 w-2 rounded-full bg-gradient-to-r from-indigo-500 via-cyan-400 to-fuchsia-500 shadow-[0_0_14px_rgba(34,211,238,.65)]" />
              SEO + GEO growth infrastructure for modern publishers
              <ArrowUpRight className="h-3.5 w-3.5 text-indigo-500 dark:text-cyan-300" />
            </motion.div>

            <motion.h1 {...fade} transition={{ ...fade.transition, delay: 0.05 }} className="mx-auto mt-7 max-w-5xl text-balance text-5xl font-black leading-[0.95] tracking-[-0.055em] sm:text-6xl md:text-7xl lg:text-[6.4rem]">
              Turn search demand into
              <span className="block bg-[linear-gradient(100deg,#4f46e5_0%,#2F6B4C_48%,#d946ef_100%)] bg-clip-text text-transparent">compounding growth</span>
            </motion.h1>

            <motion.p {...fade} transition={{ ...fade.transition, delay: 0.1 }} className="mx-auto mt-7 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg dark:text-slate-300">
              BlogPilot connects research, content, technical SEO, AI-search visibility, publishing, and performance into one evidence-first growth workflow
            </motion.p>

            <motion.div {...fade} transition={{ ...fade.transition, delay: 0.15 }} className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/signup" className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-indigo-300/25 bg-[linear-gradient(135deg,#4f46e5_0%,#2F6B4C_56%,#d946ef_100%)] px-7 text-sm font-bold text-white shadow-[0_20px_45px_-24px_rgba(79,70,229,.85)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_24px_52px_-22px_rgba(6,182,212,.6)]">
                Start building your growth system <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/free-tools" className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-indigo-200 bg-white/85 px-7 text-sm font-semibold text-slate-800 shadow-sm backdrop-blur transition hover:border-indigo-300 hover:bg-white dark:border-slate-700 dark:bg-slate-900/85 dark:text-slate-100">
                Explore free tools
              </Link>
            </motion.div>

            <motion.div {...fade} transition={{ ...fade.transition, delay: 0.2 }} className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11px] font-medium text-slate-400">
              <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-500" />10 free credits</span>
              <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-500" />No card to start</span>
              <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-500" />Human approval stays in control</span>
            </motion.div>

            <motion.div {...fade} transition={{ ...fade.transition, delay: 0.25 }}>
              <ProductWindow />
            </motion.div>
          </div>
        </section>

        <section className="border-y border-slate-200 bg-white/80 dark:border-white/10 dark:bg-slate-900/50">
          <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
            <div className="grid gap-5 md:grid-cols-4">
              {[
                ['One workspace', 'Research → optimize → publish'],
                ['Evidence-first', 'Signals you can inspect and act on'],
                ['AI-search ready', 'GEO built alongside classic SEO'],
                ['Always human-led', 'Automation with approval at the edge'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-950">
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-cyan-600">{label}</p>
                  <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-100">{value}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <GrowthAtlas />

        <section id="platform" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-24 sm:px-6 lg:px-8">
          <motion.div {...fade} className="max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-600">The platform</p>
            <h2 className="mt-3 text-4xl font-black tracking-[-0.045em] sm:text-5xl">
              Everything your search growth team needs. Nothing hidden behind a maze of tabs
            </h2>
            <p className="mt-5 text-lg leading-8 text-slate-600 dark:text-slate-300">
              Start with the opportunity. Follow the evidence. Let the system carry the repeatable work while your team owns the final call
            </p>
          </motion.div>

          <div className="mt-14 grid gap-5 md:grid-cols-2">
            {[
              { icon: Search, title: 'Research that starts with demand', body: 'Discover keywords, competitor gaps, SERP patterns, content opportunities, and connected-site signals before a draft is written' },
              { icon: FileText, title: 'Content that arrives ready to review', body: 'Generate structured articles with sources, internal-link opportunities, SEO checks, and a clear path from brief to publish' },
              { icon: Globe2, title: 'SEO + GEO in the same workflow', body: 'Audit AI-search readiness, citations, entities, crawler access, answer structure, and classic technical SEO together' },
              { icon: BarChart3, title: 'Performance becomes the next brief', body: 'Turn search performance and detected decay into prioritized refreshes instead of letting winning content go stale' },
            ].map((item, index) => {
              const Icon = item.icon;
              return (
                <motion.article {...fade} transition={{ ...fade.transition, delay: index * 0.06 }} key={item.title} className="group rounded-[26px] border border-slate-200 bg-white p-7 shadow-sm transition hover:-translate-y-1 hover:shadow-xl hover:shadow-slate-900/5 dark:border-slate-800 dark:bg-slate-950">
                  <div className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-950 text-white dark:bg-white dark:text-slate-950"><Icon className="h-5 w-5" /></div>
                  <h3 className="mt-6 text-xl font-extrabold tracking-tight">{item.title}</h3>
                  <p className="mt-3 text-sm leading-7 text-slate-500 dark:text-slate-400">{item.body}</p>
                  <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">See how it fits <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></span>
                </motion.article>
              );
            })}
          </div>
        </section>

        <section id="workflow" className="border-y border-slate-200 bg-slate-950 text-white dark:border-white/10">
          <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
            <div className="grid gap-14 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
              <motion.div {...fade} className="lg:sticky lg:top-32">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-400">How it works</p>
                <h2 className="mt-4 text-4xl font-black tracking-[-0.045em] sm:text-5xl">One loop. Repeated until growth compounds</h2>
                <p className="mt-5 max-w-md text-base leading-7 text-slate-300">
                  The interface keeps surfacing the next useful decision instead of asking you to manage a dozen disconnected tools
                </p>
              </motion.div>

              <div className="space-y-4">
                {[
                  ['01', 'Find the opportunity', 'Search demand, competitor gaps, technical issues, and AI-search signals become a prioritized queue.'],
                  ['02', 'Build the page', 'Research becomes a brief, the brief becomes content, and important claims stay reviewable.'],
                  ['03', 'Ship with confidence', 'Run the pre-flight checks, make the final decision, then publish to the connected destination.'],
                  ['04', 'Learn from the result', 'Performance, decay, and new search evidence feed the next cycle.'],
                ].map(([number, title, body]) => (
                  <motion.div {...fade} key={number} className="group rounded-[26px] border border-white/10 bg-white/[0.04] p-6 transition hover:bg-white/[0.07]">
                    <div className="flex gap-5">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white text-sm font-black text-slate-950">{number}</span>
                      <div><h3 className="text-xl font-bold">{title}</h3><p className="mt-2 text-sm leading-7 text-slate-300">{body}</p></div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
          <motion.div {...fade} className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-600">Free SEO toolkit</p>
              <h2 className="mt-3 text-4xl font-black tracking-[-0.045em] sm:text-5xl">Useful before you ever create an account</h2>
              <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600 dark:text-slate-300">
                Start with focused SEO, GEO, AI-search, and technical tools. Use the connected workspace when you are ready to scale the workflow
              </p>
            </div>
            <Link href="/free-tools" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">Browse all tools <ArrowUpRight className="h-4 w-4" /></Link>
          </motion.div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {featuredTools.map((tool) => (
              <Link key={tool.slug} href={tool.href} className="group block rounded-[24px] border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-xl hover:shadow-slate-900/5 dark:border-slate-800 dark:bg-slate-950">
                <div className="flex items-start justify-between gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-900 dark:text-slate-200"><Layers3 className="h-4 w-4" /></span>
                  <ArrowUpRight className="h-4 w-4 text-slate-300 transition group-hover:text-cyan-500" />
                </div>
                <h3 className="mt-6 text-lg font-bold">{tool.title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">{tool.description}</p>
                <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-cyan-600">Try it free <ArrowRight className="h-3.5 w-3.5" /></span>
              </Link>
            ))}
          </div>
        </section>

        <section id="pricing" className="border-y border-slate-200 bg-white dark:border-white/10 dark:bg-slate-900/40">
          <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
            <motion.div {...fade} className="mx-auto max-w-3xl text-center">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-600">Simple pricing</p>
              <h2 className="mt-3 text-4xl font-black tracking-[-0.045em] sm:text-5xl">Start small. Scale when the workflow earns its place</h2>
              <p className="mt-5 text-base leading-7 text-slate-600 dark:text-slate-300">
                Every account starts with a free allocation. Choose the operating level that matches your publishing volume, then upgrade only when you need more capacity
              </p>
            </motion.div>

            <div className="mt-12 grid gap-5 lg:grid-cols-3">
              {[
                { name: 'Starter', price: '$29', detail: 'For a first site finding its rhythm', features: ['50 AI credits / month', '3 connected sites', 'Pre-publish quality gate'] },
                { name: 'Pro', price: '$79', detail: 'For publishers running a steady content engine', features: ['200 AI credits / month', '15 connected sites', 'Advanced SEO workflows', 'Auto-publish support', 'Growth analytics'], featured: true },
                { name: 'Agency', price: '$199', detail: 'For networks and client portfolios', features: ['2,000 AI credits / month', 'Unlimited connected sites', 'Autopilot workflows', 'Advanced operations', 'Full analytics suite'] },
              ].map((plan) => (
                <article key={plan.name} className={plan.featured ? 'relative rounded-[28px] bg-slate-950 p-7 text-white shadow-2xl shadow-slate-950/15 dark:bg-white dark:text-slate-950' : 'rounded-[28px] border border-slate-200 bg-white p-7 shadow-sm dark:border-slate-800 dark:bg-slate-950'}>
                  {plan.featured && <span className="absolute -top-3 left-7 rounded-full bg-cyan-400 px-3 py-1 text-[10px] font-black uppercase tracking-[0.16em] text-slate-950">Most popular</span>}
                  <p className="text-xs font-bold uppercase tracking-[0.18em] opacity-60">{plan.name}</p>
                  <p className="mt-4 text-5xl font-black tracking-[-0.05em]">{plan.price}<span className="text-sm font-semibold opacity-60">/month</span></p>
                  <p className="mt-3 min-h-12 text-sm leading-6 opacity-65">{plan.detail}</p>
                  <div className="mt-6 space-y-3 border-t border-current/10 pt-6">
                    {plan.features.map((feature) => <div key={feature} className="flex items-start gap-2.5 text-sm"><Check className="mt-0.5 h-4 w-4 shrink-0 text-cyan-500" /><span>{feature}</span></div>)}
                  </div>
                  <Link href="/signup" className={plan.featured ? 'mt-8 inline-flex w-full items-center justify-center rounded-xl bg-white px-4 py-3 text-sm font-bold text-slate-950 dark:bg-slate-950 dark:text-white' : 'mt-8 inline-flex w-full items-center justify-center rounded-xl bg-slate-950 px-4 py-3 text-sm font-bold text-white dark:bg-white dark:text-slate-950'}>
                    Choose plan
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-4xl px-4 py-24 sm:px-6">
          <motion.div {...fade} className="rounded-[32px] border border-cyan-200 bg-gradient-to-br from-cyan-50 via-white to-blue-50 p-8 text-center sm:p-12 dark:border-cyan-900/40 dark:from-cyan-950/30 dark:via-slate-950 dark:to-blue-950/30">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-slate-950 text-white shadow-lg dark:bg-white dark:text-slate-950"><Zap className="h-5 w-5" /></div>
            <h2 className="mt-6 text-4xl font-black tracking-[-0.05em]">Your next growth opportunity is already somewhere in the data</h2>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-slate-600 dark:text-slate-300">
              Start with the free tools or connect your first site and let BlogPilot turn scattered SEO work into a repeatable operating system
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/signup" className="inline-flex items-center justify-center gap-2 rounded-full bg-slate-950 px-7 py-3.5 text-sm font-bold text-white shadow-xl dark:bg-white dark:text-slate-950">Start free <ArrowRight className="h-4 w-4" /></Link>
              <Link href="/free-tools" className="inline-flex items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-7 py-3.5 text-sm font-bold text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-white">Explore free tools</Link>
            </div>
          </motion.div>
        </section>
      </div>

      <footer className="border-t border-slate-200 bg-white dark:border-white/10 dark:bg-slate-950">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-[1.4fr_repeat(3,1fr)]">
            <div>
              <Link href="/" className="inline-flex items-center gap-3 text-slate-950 dark:text-white" aria-label="BlogPilot home">
                <span className="grid h-10 w-10 place-items-center rounded-[14px] bg-[linear-gradient(135deg,#1D4B37_0%,#9FC4B0_58%,#d946ef_100%)] text-[12px] font-black text-white shadow-[0_10px_30px_-12px_rgba(34,211,238,.5)]">BP</span>
                <span className="text-[18px] font-extrabold tracking-[-0.04em]">BlogPilot<span className="text-cyan-500">.</span></span>
              </Link>
              <p className="mt-4 max-w-sm text-sm leading-7 text-slate-500 dark:text-slate-400">
                The growth system for publishers who want better SEO decisions, stronger content, and a cleaner path from evidence to execution
              </p>
            </div>
            {[
              { title: 'Product', links: [['Platform', '/features'], ['How it works', '#workflow'], ['Pricing', '/pricing'], ['Free tools', '/free-tools']] },
              { title: 'Learn', links: [['About', '/about'], ['Resources', '/resources'], ['Methodology', '/methodology'], ['Comparisons', '/compare'], ['FAQ', '/faq']] },
              { title: 'Trust', links: [['Security', '/security'], ['Contact', '/contact'], ['Privacy', '/privacy'], ['Cookies', '/cookies'], ['Terms', '/terms']] },
              { title: 'Account', links: [['Start free', '/signup'], ['Sign in', '/login']] },
            ].map((column) => (
              <nav key={column.title} aria-label={column.title}>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">{column.title}</p>
                <div className="mt-4 space-y-2.5">
                  {column.links.map(([label, href]) => <Link key={label} href={href} className="block text-sm text-slate-500 transition hover:text-slate-950 dark:text-slate-400 dark:hover:text-white">{label}</Link>)}
                </div>
              </nav>
            ))}
          </div>
          <div className="mt-10 flex flex-col gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
            <p className="text-xs text-slate-400">© 2026 BlogPilot AI. All rights reserved</p>
            <p className="text-xs font-semibold text-slate-400">Research → Decide → Publish → Learn</p>
          </div>
        </div>
      </footer>
    </div>
    </MotionConfig>
  );
}
