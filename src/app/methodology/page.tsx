import type { Metadata } from 'next';
import Link from 'next/link';
import { absoluteUrl } from '@/lib/site';
import { PageMasthead } from '@/components/site/page-masthead';

export const metadata: Metadata = {
  title: 'Methodology — How BlogPilot Measures SEO & GEO',
  description: 'See how BlogPilot separates observed evidence from inference, scores SEO and GEO signals with documented weights, and states every limit before you act',
  alternates: { canonical: absoluteUrl('/methodology') },
  openGraph: {
    title: 'Methodology — How BlogPilot Measures SEO & GEO',
    description: 'See how BlogPilot separates observed evidence from inference, scores SEO and GEO signals with documented weights, and states every limit before you act',
    url: absoluteUrl('/methodology'),
    type: 'article',
    siteName: 'BlogPilot AI',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Methodology — How BlogPilot Measures SEO & GEO',
    description: 'See how BlogPilot separates observed evidence from inference, scores SEO and GEO signals with documented weights, and states every limit before you act',
  },
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'TechArticle',
  headline: 'Methodology — How BlogPilot Measures SEO & GEO',
  description: 'See how BlogPilot separates observed evidence from inference, scores SEO and GEO signals with documented weights, and states every limit before you act',
  url: absoluteUrl('/methodology'),
  isPartOf: { '@id': absoluteUrl('/') + '#website' },
  publisher: { '@type': 'Organization', name: 'BlogPilot AI', url: absoluteUrl('/') },
};

const sections = [
  {
    title: '1. Measure what can be observed',
    body: 'Audits prioritize HTTP responses, rendered or delivered HTML, metadata, headings, links, robots directives, sitemaps, structured data, and other signals the checker can inspect directly. A measured result is never upgraded into a claim about an unseen system',
  },
  {
    title: '2. Separate evidence from inference',
    body: 'A missing citation link, a blocked crawler, or a conflicting entity name is an observable condition. A prediction such as “this page will be cited by an AI assistant” is not directly observable from a static audit, so BlogPilot does not present it as a certainty',
  },
  {
    title: '3. Use transparent scoring',
    body: 'Composite scores are prioritization models created by BlogPilot. For example, the GEO score combines technical health, AI-search readiness, and citation readiness using documented internal weights. These are diagnostic frameworks, not official Google, OpenAI, Anthropic, or industry ranking scores',
  },
  {
    title: '4. Keep people in the publishing loop',
    body: 'AI-assisted research and writing can accelerate workflows, but factual accuracy, originality, disclosures, editorial quality, and final publishing decisions remain the publisher’s responsibility',
  },
  {
    title: '5. Validate after the fix',
    body: 'An audit is a feedback loop. After changing a page, re-run the relevant checker and confirm the observed condition moved. For search performance, keep using Search Console or analytics — no diagnostic tool can manufacture ranking evidence',
  },
  {
    title: '6. Understand the limits',
    body: 'Search engines and answer systems use proprietary retrieval, ranking, freshness, policy, and query-dependent signals. No public SEO or GEO checker can guarantee rankings, traffic, revenue, or AI citations from page-level observations alone',
  },
];

const pipeline = [
  ['01', 'Inspect', 'Collect the page and site signals the checker can directly observe.'],
  ['02', 'Normalize', 'Turn different page structures and technical responses into comparable signals.'],
  ['03', 'Detect', 'Identify missing, conflicting, blocked, weak, or incomplete conditions.'],
  ['04', 'Compare', 'Evaluate the observed condition against the task-specific diagnostic standard.'],
  ['05', 'Prioritize', 'Rank issues by practical impact and the strength of available evidence.'],
  ['06', 'Explain', 'Show the evidence, why it matters, and the next action rather than only a score.'],
  ['07', 'Verify', 'Re-run the relevant check after a change and confirm the observed condition moved.'],
] as const;

const scoreDimensions = [
  ['Technical health', 'Crawlability, response behavior, metadata, headings, links, structured data, and other directly inspectable technical signals.'],
  ['Content quality signals', 'Structure, intent alignment, completeness, readability, entities, sources, and other observable page characteristics.'],
  ['AI-search readiness', 'Signals related to answer structure, entity clarity, citation readiness, and machine-readable context.'],
  ['Opportunity evidence', 'Search and site evidence used to prioritize actions; connected first-party data is treated separately from page-level inference.'],
];

export default function MethodologyPage() {
  const delayFor = (index: number) => ({ '--reveal-delay': `${Math.min(index, 6) * 60}ms` }) as React.CSSProperties;

  return (
    <main className="site-hero-mesh mx-auto max-w-[1280px] px-5 py-12 sm:px-8 md:py-16 lg:px-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <PageMasthead
        dateline="BlogPilot AI"
        section="Methodology"
        title="See exactly why each recommendation is made"
        lede="Evidence before inference: every score ships with the signal it came from, the weights behind it, and the place it could be wrong — so you can trust the audit before you act on it"
      />

      <section className="relative mt-10 overflow-hidden rounded-[30px] border border-[#E2E3DE] bg-white p-7 sm:p-9" data-reveal>
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(32rem_18rem_at_85%_-15%,rgba(10,119,118,.06),transparent_70%),radial-gradient(26rem_16rem_at_0%_115%,rgba(211,154,79,.05),transparent_72%)]" aria-hidden="true" />
        <div className="relative flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="site-kicker text-[#8F5A14]">Transparent process</p>
            <h2 className="site-h2--sm mt-2 text-[#111614]">From observable signal to verified action</h2>
          </div>
          <span className="site-kicker text-[#4A504C]">7-step diagnostic loop</span>
        </div>
        <div className="relative mt-7 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {pipeline.map(([number, title, body], index) => (
            <div key={number} className="rounded-2xl border border-[#E2E3DE] bg-[#F4F4F1] p-4 transition hover:border-[#1D4B37]/30 hover:bg-white" data-reveal style={delayFor(index)}>
              <div className="flex items-center gap-2">
                <span className="font-story grid size-7 place-items-center rounded-lg bg-[#111614] text-[11.5px] font-bold text-white">{number}</span>
                <h3 className="font-display text-sm font-semibold tracking-[-0.01em] text-[#111614]">{title}</h3>
              </div>
              <p className="site-meta mt-2 text-[#4A504C]">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="site-card mt-6 p-7 sm:p-9" data-reveal>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="site-kicker text-[#1D4B37]">Diagnostic scorecard</p>
            <h2 className="site-h2--sm mt-2 text-[#111614]">Scores organize evidence; they do not replace it</h2>
          </div>
        </div>
        <div className="mt-6 divide-y divide-[#F0F1ED] overflow-hidden rounded-2xl border border-[#E2E3DE]">
          {scoreDimensions.map(([title, body]) => (
            <div key={title} className="grid gap-2 p-5 sm:grid-cols-[190px_1fr] sm:gap-6">
              <h3 className="font-display text-sm font-semibold text-[#111614]">{title}</h3>
              <p className="text-sm leading-6 text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
        <p className="mt-5 text-xs leading-6 text-muted-foreground">
          Composite scores are BlogPilot prioritization models. They are not official Google, OpenAI, Anthropic, or industry ranking scores, and they never imply a ranking or citation guarantee
        </p>
      </section>

      <div className="mt-12 space-y-5">
        {sections.map((section, index) => (
          <section key={section.title} className="site-card p-7" data-reveal style={delayFor(index)}>
            <h2 className="site-card-title text-[#111614]">{section.title}</h2>
            <p className="site-body mt-3 text-muted-foreground">{section.body}</p>
          </section>
        ))}
      </div>

      <section className="relative mt-8 overflow-hidden rounded-[28px] border border-[#111614]/15 bg-[#111614] p-7 text-white" data-reveal>
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(26rem_14rem_at_90%_-20%,rgba(17,168,154,.22),transparent_70%)]" aria-hidden="true" />
        <div className="relative">
          <h2 className="site-h2--sm text-[#FFFFFF]">Explore the checks themselves</h2>
          <p className="site-body mt-3 max-w-2xl text-white/70">
            Start with a public audit, then use the focused tools for citations, entities, crawlers, schema, answer structure, technical SEO, and keyword opportunities
          </p>
          <Link href="/free-tools" className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#FFFFFF] px-5 py-3 text-sm font-bold text-[#111614] transition hover:-translate-y-0.5 hover:bg-white">
            Explore free SEO &amp; GEO tools
          </Link>
        </div>
      </section>
    </main>
  );
}
