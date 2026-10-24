/**
 * Shared comparison template (Phase 12 §19–20, §55). Fixed quality gate:
 * every page renders positioning, fair strengths, OUR limitations, verdict,
 * FAQ (with JSON-LD), and product CTA — no thin pages possible by
 * construction. Facts come from the data file (verified), never invented.
 */

import Link from 'next/link';
import { ArrowRight, Check, Minus } from 'lucide-react';
import { BLOGPILOT_FACTS, type CompetitorFacts } from '@/lib/compare/competitors';
import { PageMasthead } from '@/components/site/page-masthead';

export function ComparePage({ facts }: { facts: CompetitorFacts }) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: facts.faq.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
  return (
    <div className="mx-auto max-w-[900px] px-5 py-12 sm:px-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <PageMasthead
        dateline="BlogPilot AI"
        section="Comparisons — updated 2026"
        title={`BlogPilot AI vs ${facts.competitor}`}
        lede={`${facts.competitorTagline} This page states what each product verifiably does, where BlogPilot falls short, and which operator each fits — opinion is labeled as opinion`}
        serif
      />

      <section aria-label={`${facts.competitor} positioning`} className="site-card mt-8 p-6" data-reveal>
        <h2 className="site-card-title text-[#111614]">What {facts.competitor} is known for</h2>
        <ul className="mt-3 space-y-2">
          {facts.knownFor.map((k) => (
            <li key={k} className="flex items-start gap-2 text-sm text-muted-foreground">
              <Check className="mt-0.5 size-4 shrink-0 text-muted-foreground" /> {k}
            </li>
          ))}
        </ul>
        <h3 className="font-display mt-5 text-sm font-semibold text-[#111614]">Where they are strongest (fair assessment)</h3>
        <ul className="mt-2 space-y-2">
          {facts.theirStrengths.map((k) => (
            <li key={k} className="flex items-start gap-2 text-sm text-muted-foreground">
              <Check className="mt-0.5 size-4 shrink-0 text-[#1D4B37]" /> {k}
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Where BlogPilot falls short" className="site-card mt-4 border-[#8F5A14]/25 bg-[#FFFFFF] p-6" data-reveal>
        <h2 className="site-card-title text-[#111614]">Where BlogPilot falls short (stated limitations)</h2>
        <ul className="mt-3 space-y-2">
          {facts.ourLimitations.map((k) => (
            <li key={k} className="flex items-start gap-2 text-sm text-muted-foreground">
              <Minus className="mt-0.5 size-4 shrink-0 text-[#8F5A14]" /> {k}
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Where BlogPilot wins" className="site-card mt-4 p-6" data-reveal>
        <h2 className="site-card-title text-[#111614]">Where BlogPilot wins (verified product facts)</h2>
        <ul className="mt-3 space-y-2">
          {facts.ourStrengths.map((k) => (
            <li key={k} className="flex items-start gap-2 text-sm text-muted-foreground">
              <Check className="mt-0.5 size-4 shrink-0 text-[#1D4B37]" /> {k}
            </li>
          ))}
        </ul>
        <dl className="mt-4 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
          {[
            ['Plans', BLOGPILOT_FACTS.price],
            ['AI credits', BLOGPILOT_FACTS.credits],
            ['Sites', BLOGPILOT_FACTS.sites],
            ['Languages', BLOGPILOT_FACTS.languages],
            ['Free tools', BLOGPILOT_FACTS.freeTools],
            ['Trial', BLOGPILOT_FACTS.trial],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl border border-border/60 px-3 py-2">
              <dt className="font-semibold text-foreground">{k}</dt>
              <dd className="mt-0.5">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-label="Verdict" className="site-card mt-4 p-6" data-reveal>
        <h2 className="site-card-title text-[#111614]">Our take (opinion, labeled)</h2>
        <p className="mt-2 text-sm leading-relaxed"><span className="font-semibold">Choose {facts.competitor} if:</span> <span className="text-muted-foreground">{facts.bestForThem}</span></p>
        <p className="mt-2 text-sm leading-relaxed"><span className="font-semibold">Choose BlogPilot if:</span> <span className="text-muted-foreground">{facts.bestForUs}</span></p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/signup" className="inline-flex items-center gap-2 rounded-full bg-[#111614] px-5 py-2.5 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-[#1D4B37]">
            Start free <ArrowRight className="size-4" />
          </Link>
          <Link href="/free-tools" className="inline-flex items-center gap-2 rounded-full border border-[#E2E3DE] bg-white px-5 py-2.5 text-sm font-semibold text-[#111614] transition hover:-translate-y-0.5 hover:bg-[#F7F7F4]">
            Try the free tools first
          </Link>
        </div>
        <p className="mt-2 text-[12.5px] text-muted-foreground">10 free credits included, no card required</p>
      </section>

      <section aria-label="Frequently asked questions" className="site-card mt-4 p-6" data-reveal>
        <h2 className="site-card-title text-[#111614]">Frequently asked questions</h2>
        <dl className="mt-3 space-y-3">
          {facts.faq.map((f) => (
            <div key={f.q}>
              <dt className="text-sm font-semibold">{f.q}</dt>
              <dd className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{f.a}</dd>
            </div>
          ))}
        </dl>
      </section>

      <p className="mt-6 text-[12.5px] leading-relaxed text-muted-foreground/70">
        Competitor descriptions reflect widely documented positioning as of 2026; verify current
        features and pricing on the vendor’s site before deciding. No scraped or copied content is used on this page
      </p>
    </div>
  );
}
