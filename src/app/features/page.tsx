import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Bot, ChartNoAxesCombined, Check, FileText, Globe2, Search, ShieldCheck, Workflow, Zap } from 'lucide-react';
import { absoluteUrl } from '@/lib/site';
import { PageMasthead } from '@/components/site/page-masthead';

export const metadata: Metadata = {
  title: 'AI SEO Platform Features — Research to Revenue',
  description: 'Explore BlogPilot features: keyword and competitor research, AI article writing, on-page SEO, GEO and AI-citation audits, WordPress publishing, decay detection and revenue analytics',
  alternates: { canonical: absoluteUrl('/features') },
};

const pillars = [
  { icon: Search, eyebrow: 'Discover', title: 'Find the opportunities worth doing next', body: 'Turn search, competitor, and site evidence into a ranked queue of practical opportunities', items: ['Keyword and content gaps', 'Competitor opportunity analysis', 'Search Console signals', 'Growth opportunity scoring'] },
  { icon: FileText, eyebrow: 'Create', title: 'Turn evidence into publishable content', body: 'Build briefs and drafts around intent, structure, sources, entities, links, and a clear quality gate', items: ['Content briefs and outlines', 'AI-assisted article generation', 'Pre-publish quality checks', 'Content history and versions'] },
  { icon: Globe2, eyebrow: 'Be found', title: 'Prepare for search and AI answers', body: 'Keep classic SEO and AI-search readiness in one workflow', items: ['GEO and AI visibility audits', 'Citation-readiness signals', 'Entity consistency checks', 'AI-answer optimization'] },
  { icon: Workflow, eyebrow: 'Operate', title: 'Connect the work to where it ships', body: 'Keep publishing, monitoring, recovery, and repeatable workflows close to the evidence that triggered them', items: ['Connected sites', 'WordPress and publishing workflows', 'Scheduled content operations', 'Recovery and refresh loops'] },
  { icon: ChartNoAxesCombined, eyebrow: 'Measure', title: 'See what happened after you published', body: 'Use first-party performance data and site evidence to understand momentum, decay, and outcomes', items: ['Search Console performance', 'Content decay detection', 'Growth and revenue analytics', 'Opportunity-to-outcome loops'] },
  { icon: Zap, eyebrow: 'Scale', title: 'Automate the repeatable, keep judgment human', body: 'Guardrailed automation handles repeatable work while editorial and high-risk decisions remain reviewable', items: ['Policy-bound automation', 'Approval-aware actions', 'Usage and credit controls', 'Operational activity history'] },
];

const workflow = [
  ['01', 'Research', 'Collect search, site, competitor, and AI-visibility evidence.'],
  ['02', 'Prioritize', 'Turn evidence into a ranked queue of practical opportunities.'],
  ['03', 'Build', 'Generate the brief and content with sources, structure, and quality checks.'],
  ['04', 'Ship', 'Publish to the connected destination when the workflow is ready.'],
  ['05', 'Learn', 'Measure performance, detect decay, and feed the next cycle.'],
];

const delayFor = (index: number) => ({ '--reveal-delay': `${index * 70}ms` }) as React.CSSProperties;

export default function FeaturesPage() {
  const jsonLd = { '@context': 'https://schema.org', '@type': 'WebPage', name: 'BlogPilot AI Platform Features', url: absoluteUrl('/features'), description: 'BlogPilot AI features for SEO research, content, GEO, publishing, automation, and analytics' };

  return (
    <main className="relative overflow-hidden">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* ── Masthead ── */}
      <PageMasthead
        dateline="BlogPilot AI"
        section="01 — The platform"
        title="One platform for research, content and revenue"
        lede="Keyword research, AI writing, technical SEO, GEO visibility, autopilot publishing and revenue analytics — connected in one workflow, so nothing gets lost between tools"
        actions={
          <>
            <Link href="/signup" className="site-action">
              Start free <ArrowRight className="size-4" />
            </Link>
            <Link href="/free-tools" className="site-action site-action--ghost">
              Explore free tools
            </Link>
          </>
        }
      />

      {/* ── Capability map ── */}
      <section className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8 lg:px-10 sm:py-24">
        <div className="max-w-2xl" data-reveal>
          <p className="site-kicker text-[#6E3F14]">Capability map</p>
          <h2 className="site-h2 mt-3 text-[#111614]">
            Six layers. One connected workflow
          </h2>
          <p className="site-body mt-4 max-w-xl text-[#4A504C]">
            Most stacks need five subscriptions to cover this. BlogPilot runs them as one system — each layer feeds the next with the evidence it gathered
          </p>
        </div>
        <div className="mt-12 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {pillars.map((pillar, index) => {
            const Icon = pillar.icon;
            return (
              <article
                key={pillar.title}
                data-reveal
                data-tilt
                style={delayFor(index)}
                className="site-card group p-7 hover:border-[#1D4B37]/30 hover:shadow-[0_28px_60px_-34px_rgba(18,51,62,.3)]"
              >
                <div className="flex items-center justify-between">
                  <span className="icon-tile size-11">
                    <Icon className="size-5" />
                  </span>
                  <span className="site-kicker text-[#8F5A14]">{pillar.eyebrow}</span>
                </div>
                <h3 className="site-h3 mt-7 text-[#111614]">{pillar.title}</h3>
                <p className="site-body mt-3 text-[#666B66]">{pillar.body}</p>
                <ul className="site-meta mt-6 space-y-3 border-t border-[#F0F1ED] pt-5 text-[#4A504C]">
                  {pillar.items.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <Check className="mt-0.5 size-4 shrink-0 text-[#1D4B37]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </section>

      {/* ── Workflow ── */}
      <section className="relative overflow-hidden border-y border-[#E2E3DE] bg-[#F7F4ED] py-16 sm:py-24">
        <div className="relative mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
          <div className="grid gap-12 lg:grid-cols-[.7fr_1.3fr]">
            <div data-reveal>
              <p className="site-kicker text-[#8F5A14]">02 — The workflow</p>
              <h2 className="site-h2 mt-4 text-[#111614]">
                From signal to shipped result
              </h2>
              <p className="site-body mt-5 max-w-md text-[#4A504C]">
                The differentiator is keeping the next action attached to the evidence that justified it
              </p>
              <Link href="/signup" className="site-action mt-7">
                Start the loop <ArrowUpRight className="size-4" />
              </Link>
            </div>
            <ol className="ledger">
              {workflow.map(([number, title, body], index) => (
                <li
                  key={number}
                  data-reveal
                  style={delayFor(index)}
                  className="grid grid-cols-[52px_1fr] gap-4 border-b border-[#E2E3DE] py-5 last:border-b-0"
                >
                  <div className="font-mono grid size-9 place-items-center border border-[#E2E3DE] bg-[#111614] text-[12px] font-semibold tabular-nums text-white">
                    {number}
                  </div>
                  <div>
                    <h3 className="site-card-title text-[#111614]">{title}</h3>
                    <p className="site-meta mt-1.5 text-[#4A504C]">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* ── Closing ── */}
      <section className="mx-auto max-w-5xl px-5 py-16 text-center sm:px-6 sm:py-24">
        <div data-reveal className="mx-auto">
          <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#111614] text-white">
            <Bot className="size-5" />
          </div>
          <h2 className="site-h2 mx-auto mt-6 max-w-3xl text-[#111614]">
            Your SEO stack should help you decide — not just display data
          </h2>
          <p className="site-body mx-auto mt-5 max-w-2xl text-[#666B66]">
            Start with the free tools, then connect your site and let BlogPilot turn analysis into a repeatable growth loop — with your team on the final call
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/pricing" className="inline-flex items-center justify-center gap-2 rounded-full bg-[#111614] px-7 py-3.5 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:bg-[#1D4B37]">
              View pricing <ArrowRight className="size-4" />
            </Link>
            <Link href="/guides" className="inline-flex items-center justify-center gap-2 rounded-full border border-[#E2E3DE] bg-white px-7 py-3.5 text-sm font-bold text-[#111614] transition hover:-translate-y-0.5 hover:bg-[#F7F7F4]">
              Explore guides
            </Link>
          </div>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-[#666B66]">
            <span className="inline-flex items-center gap-2"><ShieldCheck className="size-4 text-[#1D4B37]" /> AES-256-GCM credential encryption</span>
            <span className="inline-flex items-center gap-2"><Check className="size-4 text-[#1D4B37]" /> Human approval before publishing</span>
          </div>
        </div>
      </section>
    </main>
  );
}
