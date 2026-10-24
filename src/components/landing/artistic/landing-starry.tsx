'use client';

import Link from 'next/link';
import { useRef } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Check,
  FileText,
  Globe2,
  Layers3,
  MoonStar,
  Search,
  Sparkles,
  Telescope,
} from 'lucide-react';
import {
  MotionConfig,
  motion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import { ALL_TOOLS } from '@/lib/free-tools/tool-registry';
import { useCurrentYear } from '@/hooks/use-hydration-safe-time';
import { NightLake } from '@/components/landing/artistic/night-lake';
import { GrowthGlobe } from '@/components/landing/artistic/growth-globe';

const fade = {
  initial: { opacity: 0, y: 22 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-80px' },
  transition: { duration: 0.8, ease: [0.16, 1, 0.3, 1] as const },
};

const featuredTools = [
  'seo-page-audit',
  'keyword-gap-analyzer',
  'geo-audit',
  'page-speed-checker',
  'ai-entity-graph',
  'internal-link-finder',
]
  .map((slug) => ALL_TOOLS.find((tool) => tool.slug === slug))
  .filter((tool): tool is (typeof ALL_TOOLS)[number] => Boolean(tool));

const chapters = [
  {
    eyebrow: '01 / DISCOVER',
    title: 'See the opportunity before you spend the hours.',
    body: 'BlogPilot turns search demand, competitor gaps, technical friction and AI-search signals into one prioritized view — so your next page starts with evidence, not a guess.',
    action: 'Explore the platform',
    side: 'left',
  },
  {
    eyebrow: '02 / BUILD',
    title: 'Turn evidence into pages worth publishing.',
    body: 'From research to brief to source-backed content, the workflow keeps the strategic context attached to the page. Your team moves faster without turning quality into an afterthought.',
    action: 'See the workflow',
    side: 'right',
  },
  {
    eyebrow: '03 / BE SEEN',
    title: 'Optimize for Google and the answer engines.',
    body: 'Classic SEO, entities, citations, internal links and AI-search readiness belong in the same operating picture. BlogPilot helps you improve the page for the whole discovery landscape.',
    action: 'See SEO + GEO',
    side: 'left',
  },
  {
    eyebrow: '04 / COMPOUND',
    title: 'Let performance decide what happens next.',
    body: 'Rankings, traffic, decay and fresh demand feed the next brief. The system keeps learning from the pages you actually ship instead of resetting your strategy every quarter.',
    action: 'Start the growth loop',
    side: 'right',
  },
] as const;

function StoryText({
  chapter,
  index,
  progress,
}: {
  chapter: (typeof chapters)[number];
  index: number;
  progress: ReturnType<typeof useScroll>['scrollYProgress'];
}) {
  const start = 0.22 + index * 0.19;
  const enter = useTransform(progress, [start - 0.07, start, start + 0.09], [0, 1, 1]);
  const leave = useTransform(progress, [start + 0.17, start + 0.24], [1, 0]);
  const opacity = useTransform([enter, leave], ([a, b]) => Math.min(a as number, b as number));
  const from = chapter.side === 'left' ? -92 : 92;
  const x = useTransform(progress, [start - 0.07, start, start + 0.17, start + 0.24], [from, 0, 0, chapter.side === 'left' ? -44 : 44]);
  const scale = useTransform(progress, [start - 0.07, start, start + 0.2], [0.94, 1, 0.985]);

  return (
    <motion.article
      style={{ opacity, x, scale }}
      className={[
        'absolute top-[56%] z-30 w-[min(470px,calc(100%-32px))] -translate-y-1/2',
        chapter.side === 'left' ? 'left-4 sm:left-10 lg:left-[8vw]' : 'right-4 sm:right-10 lg:right-[8vw]',
      ].join(' ')}
    >
      <div className="bp-story-card rounded-[28px] border border-white/15 bg-[#06152a]/52 p-7 shadow-[0_40px_110px_-50px_rgba(0,0,0,.95)] backdrop-blur-xl sm:p-9">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.28em] text-[#EAC987]">{chapter.eyebrow}</p>
        <h2 className="mt-4 max-w-[22ch] font-editorial text-4xl leading-[1.02] tracking-tight text-[#FFF9E9] sm:text-5xl">
          {chapter.title}
        </h2>
        <p className="mt-5 max-w-lg text-[14px] leading-7 text-[#D5E1E5] sm:text-[15px]">{chapter.body}</p>
        <Link
          href={index === 3 ? '/signup' : index === 0 ? '/features' : '#workflow'}
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#F5EEDC] px-5 py-2.5 text-sm font-bold text-[#071323] transition hover:-translate-y-0.5 hover:bg-white"
        >
          {chapter.action}
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </motion.article>
  );
}

function StoryCanvas({ year }: { year: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  const smooth = useSpring(scrollYProgress, { stiffness: 54, damping: 20, mass: 0.8 });

  const skyY = useTransform(smooth, [0, 1], [0, -80]);
  const starsY = useTransform(smooth, [0, 1], [0, -145]);
  const milkyY = useTransform(smooth, [0, 1], [0, -115]);
  const auroraY = useTransform(smooth, [0, 1], [0, -130]);
  const mtnY = useTransform(smooth, [0, 1], [0, -46]);
  const shoreY = useTransform(smooth, [0, 1], [0, 62]);
  const lakeY = useTransform(smooth, [0, 1], [0, 125]);
  const paintingScale = useTransform(smooth, [0, 1], [1.02, 1.1]);

  return (
    <section ref={ref} className="relative h-[460vh] overflow-hidden bg-[#061423]">
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        <motion.div
          style={{ scale: paintingScale }}
          className="absolute inset-0"
        >
          <NightLake p={{ skyY, starsY, milkyY, auroraY, mtnY, shoreY, lakeY }} />
        </motion.div>

        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_18%,rgba(247,226,164,.10),transparent_30%),linear-gradient(180deg,rgba(4,12,27,.02),rgba(4,12,27,.08)_58%,rgba(3,9,18,.44)_100%)]" />

        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center pt-24">
          <div className="px-4 py-1.5 font-mono text-[9px] uppercase tracking-[0.34em] text-[#EAC987]">
            Evidence-first SEO + GEO · BlogPilot
          </div>
        </div>

        <motion.div
          style={{
            opacity: useTransform(smooth, [0, 0.18], [1, 0]),
            y: useTransform(smooth, [0, 0.2], [0, -110]),
          }}
          className="absolute inset-x-0 bottom-[8%] z-20 px-5 text-center"
        >
          <p className="mx-auto max-w-3xl font-mono text-[10px] font-semibold uppercase tracking-[0.3em] text-[#EAC987]">
            Search intelligence for the pages that matter
          </p>
          <h1 className="mx-auto mt-5 max-w-4xl font-editorial text-[2.65rem] leading-[0.96] tracking-[-0.018em] text-[#FFF9ED] sm:text-6xl lg:text-[5.55rem]">
            Find the signal.
            <span className="block italic text-[#F1D28F]">Build the page.</span>
            <span className="block">Keep the growth.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-[14px] leading-7 text-[#D8E4E6] sm:text-[15px]">
            BlogPilot connects research, content, technical SEO, AI-search visibility and performance
            into one calm workflow — so every page has a reason, an evidence trail and a next move.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link href="/signup" className="inline-flex h-12 items-center gap-2 rounded-full bg-[#F6EEDB] px-7 text-sm font-bold text-[#071323] shadow-[0_18px_60px_-18px_rgba(245,221,164,.65)] transition hover:-translate-y-0.5 hover:bg-white">
              Start free
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/free-tools" className="inline-flex h-12 items-center gap-2 rounded-full border border-white/25 bg-white/[0.06] px-6 text-sm font-semibold text-[#F7F4E9] backdrop-blur-md transition hover:bg-white/[0.12]">
              Explore free tools
            </Link>
          </div>
          <div className="mx-auto mt-7 flex w-fit items-center gap-2 font-mono text-[9px] uppercase tracking-[0.28em] text-[#AABAC0]">
            <MoonStar className="h-3.5 w-3.5 text-[#EAC987]" />
            Scroll — the painting changes direction
          </div>
        </motion.div>

        {chapters.map((chapter, index) => (
          <StoryText key={chapter.eyebrow} chapter={chapter} index={index} progress={smooth} />
        ))}

        <div className="absolute bottom-6 left-1/2 z-30 hidden -translate-x-1/2 items-center gap-3 font-mono text-[9px] uppercase tracking-[0.25em] text-[#9EADB2] sm:flex">
          <span className="h-8 w-px overflow-hidden bg-white/15"><span className="block h-3 w-full bg-[#F1D28F] bp-scroll-line" /></span>
          <span>Scroll story · 04 chapters</span>
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-6 right-6 z-40 hidden items-center gap-2 font-mono text-[9px] uppercase tracking-[0.22em] text-white/40 lg:flex">
        <span>© {year}</span><span>BlogPilot</span>
      </div>
    </section>
  );
}

function CapabilitySection() {
  const cards = [
    { icon: Search, title: 'Discover demand', body: 'Search intent, competitive gaps, technical friction and content opportunities in one prioritized research layer.' },
    { icon: FileText, title: 'Create with evidence', body: 'Build briefs and source-backed pages while keeping structure, internal links and quality checks close to the work.' },
    { icon: Globe2, title: 'Optimize for AI search', body: 'Improve entities, citations, answer readiness and classic SEO together instead of managing disconnected checklists.' },
    { icon: BarChart3, title: 'Compound the gains', body: 'Let ranking, traffic and decay signals determine which pages deserve attention next.' },
  ];

  return (
    <section id="workflow" className="relative overflow-hidden bg-[#071827] text-[#F4EEDB]">
      <div className="absolute inset-x-0 top-0 h-px bg-[#EAC987]/20" />
      <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8 lg:py-32">
        <motion.div {...fade} className="grid gap-12 lg:grid-cols-[.75fr_1.25fr] lg:items-end">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.28em] text-[#EAC987]">The operating system</p>
            <h2 className="mt-4 max-w-xl font-editorial text-5xl leading-[0.98] tracking-[-0.02em] sm:text-6xl">
              One canvas for the work that actually drives search growth.
            </h2>
          </div>
          <p className="max-w-2xl text-[15px] leading-8 text-[#AAB9BE]">
            BlogPilot is not another dashboard that reports what happened after the fact.
            It is the connected workspace for deciding what to create, why it matters, how to make it discoverable,
            and what deserves the next round of work.
          </p>
        </motion.div>

        <div className="mt-14 grid gap-4 md:grid-cols-2">
          {cards.map((card, index) => {
            const Icon = card.icon;
            return (
              <motion.article
                key={card.title}
                {...fade}
                transition={{ ...fade.transition, delay: index * 0.06 }}
                className="group relative min-h-[280px] overflow-hidden rounded-[28px] border border-white/10 bg-white/[0.035] p-7 shadow-[0_28px_80px_-45px_rgba(0,0,0,.7)] transition duration-500 hover:-translate-y-1 hover:border-[#EAC987]/30 hover:bg-white/[0.06] sm:p-9"
              >
                <div className="absolute -right-16 -top-16 h-44 w-44 rounded-full bg-[#DDBE77]/20 blur-3xl transition duration-700 group-hover:scale-125" />
                <div className="relative">
                  <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[#162A25] text-[#F0E4C3]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <p className="mt-8 font-mono text-[10px] font-bold uppercase tracking-[0.24em] text-[#927A49]">0{index + 1}</p>
                  <h3 className="mt-3 max-w-md font-editorial text-3xl italic leading-[1.02] text-[#F6EEDB]">{card.title}</h3>
                  <p className="mt-4 max-w-lg text-sm leading-7 text-[#A9B8BC]">{card.body}</p>
                </div>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function GlobeSection() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const progress = useSpring(scrollYProgress, { stiffness: 55, damping: 20 });

  return (
    <section ref={ref} className="relative overflow-hidden bg-[#071323] py-28 text-[#F3EEDC] sm:py-36">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-[.85fr_1.15fr]">
          <motion.div {...fade}>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.28em] text-[#EAC987]">The living search map</p>
            <h2 className="mt-5 max-w-xl font-editorial text-5xl leading-[0.98] tracking-tight sm:text-6xl">
              Your market is moving. <span className="italic text-[#74D8C2]">See where it moves next.</span>
            </h2>
            <p className="mt-6 max-w-xl text-[15px] leading-8 text-[#AEBFC4]">
              Explore a 3D view of opportunity hubs and demand flows. It is a visual model of the system:
              research at the edge, connected pages at the center, and the next action always visible.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <span className="rounded-full border border-[#EAC987]/25 bg-[#EAC987]/[0.06] px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.2em] text-[#EAC987]">Opportunity hubs</span>
              <span className="rounded-full border border-[#74D8C2]/25 bg-[#74D8C2]/[0.06] px-3 py-1.5 font-mono text-[9px] uppercase tracking-[0.2em] text-[#74D8C2]">Demand flows</span>
            </div>
          </motion.div>
          <motion.div {...fade} transition={{ ...fade.transition, delay: 0.08 }} className="rounded-[30px] border border-[#EAC987]/20 bg-[#0B1B2F]/80 p-3 shadow-[0_50px_110px_-55px_rgba(0,0,0,.9)]">
            <div className="h-[410px] sm:h-[520px]">
              <GrowthGlobe progress={progress} />
            </div>
            <p className="pb-3 pt-2 text-center font-editorial text-sm italic text-[#7F9298]">Interactive illustration — explore the relationship between signals, pages and opportunity.</p>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

function ToolsSection() {
  return (
    <section className="bg-[#061423] text-[#F4EEDB]">
      <div className="mx-auto max-w-7xl px-5 py-24 sm:px-8 lg:py-32">
        <motion.div {...fade} className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.28em] text-[#EAC987]">Free instruments</p>
            <h2 className="mt-3 max-w-2xl font-editorial text-5xl leading-[0.98] sm:text-6xl">
              Useful on day one. Powerful when the system is connected.
            </h2>
          </div>
          <Link href="/free-tools" className="inline-flex items-center gap-2 text-sm font-bold text-[#F4EEDB]">
            View all free tools <ArrowUpRight className="h-4 w-4" />
          </Link>
        </motion.div>

        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {featuredTools.map((tool, index) => (
            <Link
              key={tool.slug}
              href={tool.href}
              className="group rounded-[24px] border border-white/10 bg-white/[0.035] p-6 transition duration-300 hover:-translate-y-1 hover:border-[#EAC987]/30 hover:bg-white/[0.06] hover:shadow-[0_26px_55px_-40px_rgba(0,0,0,.65)]"
            >
              <div className="flex items-start justify-between">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#162A25] text-[#F2E5C5]">
                  <Layers3 className="h-4 w-4" />
                </span>
                <span className="font-mono text-[9px] text-[#A08B67]">0{index + 1}</span>
              </div>
              <h3 className="mt-5 font-editorial text-2xl italic text-[#F4EEDB]">{tool.title}</h3>
              <p className="mt-2 line-clamp-3 text-sm leading-6 text-[#A5B3B7]">{tool.description}</p>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-[#79D6C3] transition group-hover:gap-2.5">
                Try it free <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="relative overflow-hidden bg-[#10231E] px-5 py-24 text-[#F7EFD7] sm:px-8 sm:py-32">
      <div className="absolute inset-0 opacity-70">
        <div className="absolute -left-24 top-0 h-80 w-80 rounded-full bg-[#3A8E7D]/20 blur-3xl" />
        <div className="absolute right-0 bottom-0 h-96 w-96 rounded-full bg-[#C99D5D]/20 blur-3xl" />
      </div>
      <motion.div {...fade} className="relative mx-auto max-w-4xl text-center">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.28em] text-[#EAC987]">Make the next page count</p>
        <h2 className="mx-auto mt-5 max-w-3xl font-editorial text-5xl leading-[0.98] tracking-tight sm:text-7xl">
          Stop stitching SEO work together. <span className="italic text-[#80D9C6]">Build the system.</span>
        </h2>
        <p className="mx-auto mt-6 max-w-2xl text-[15px] leading-8 text-[#BFCFC8]">
          Start with the free tools. Connect a site when you are ready. Keep the same evidence trail from the first idea to the next measurable improvement.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/signup" className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#F5EEDB] px-8 text-sm font-bold text-[#10231E] transition hover:-translate-y-0.5 hover:bg-white">
            Start free
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link href="/pricing" className="inline-flex h-12 items-center justify-center rounded-full border border-white/25 bg-white/[0.05] px-8 text-sm font-bold text-white transition hover:bg-white/[0.1]">
            See pricing
          </Link>
        </div>
        <div className="mt-7 flex items-center justify-center gap-2 text-[11px] text-[#A8BCB6]">
          <Check className="h-3.5 w-3.5 text-[#80D9C6]" />
          Free tools · no card required to explore
        </div>
      </motion.div>
    </section>
  );
}

export function LandingStarry() {
  const year = useCurrentYear(2026);

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative overflow-x-clip bg-[#071323]">
        <StoryCanvas year={year} />
        <CapabilitySection />
        <GlobeSection />
        <ToolsSection />
        <FinalCta />
        <footer className="border-t border-[#1B322D] bg-[#06101D] px-5 py-10 text-[#8EA0A5] sm:px-8">
          <div className="mx-auto flex max-w-7xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <Link href="/" className="inline-flex items-center gap-2 font-editorial text-xl italic text-[#F3EEDC]">
              <span className="grid h-8 w-8 place-items-center rounded-xl border border-[#EAC987]/35 text-[#EAC987]">✳</span>
              BlogPilot.
            </Link>
            <div className="flex flex-wrap items-center gap-5 text-xs">
              <Link href="/features" className="transition hover:text-white">Platform</Link>
              <Link href="/pricing" className="transition hover:text-white">Pricing</Link>
              <Link href="/free-tools" className="transition hover:text-white">Free tools</Link>
              <Link href="/resources" className="transition hover:text-white">Resources</Link>
              <Link href="/contact" className="transition hover:text-white">Contact</Link>
            </div>
            <p className="text-[11px]">© {year} BlogPilot AI</p>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
