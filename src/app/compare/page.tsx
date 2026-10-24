import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Scale } from 'lucide-react';
import { COMPARISONS } from '@/lib/compare/competitors';
import { absoluteUrl } from '@/lib/site';
import { PageMasthead } from '@/components/site/page-masthead';

export const metadata: Metadata = {
  title: 'SEO Platform Comparisons',
  description: 'Compare BlogPilot AI with Surfer, Semrush, and Frase using fair strengths, stated limitations, and practical operator-fit guidance',
  alternates: { canonical: absoluteUrl('/compare') },
};

export default function CompareIndexPage() {
  const jsonLd = { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'BlogPilot AI Comparisons', url: absoluteUrl('/compare'), description: 'BlogPilot AI comparison hub' };

  return (
    <main className="relative overflow-hidden">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <PageMasthead
        dateline="BlogPilot AI"
        section="Comparisons"
        title="Choose the tool for the job — not the longest feature list"
        lede="Each comparison states where the competitor is strong, where BlogPilot is limited, and which workflow each is better suited to"
      />

      <section className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8 lg:px-10 sm:py-24">
        <div className="grid gap-5 md:grid-cols-3">
          {Object.values(COMPARISONS).map((facts, index) => (
            <article key={facts.slug} className="site-card p-7 hover:border-[#1D4B37]/30" data-reveal data-tilt style={{ '--reveal-delay': `${index * 80}ms` } as React.CSSProperties}>
              <div className="flex items-center justify-between">
                <span className="icon-tile size-11"><Scale className="size-5" /></span>
                <span className="site-kicker text-[#8F5A14]">2026</span>
              </div>
              <h2 className="site-h3 mt-7 text-[#111614]">BlogPilot vs {facts.competitor}</h2>
              <p className="site-body mt-3 text-[#666B66]">{facts.competitorTagline}</p>
              <div className="mt-6 space-y-3 border-t border-[#F0F1ED] pt-5">
                {facts.ourStrengths.slice(0, 3).map((strength) => (
                  <div key={strength} className="flex items-start gap-2 text-sm text-[#4A504C]">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#1D4B37]" /><span>{strength}</span>
                  </div>
                ))}
              </div>
              <Link href={'/compare/' + facts.slug} className="mt-7 inline-flex items-center gap-2 text-sm font-bold text-[#1D4B37] transition group-hover:gap-3">
                Read comparison <ArrowRight className="size-4" />
              </Link>
            </article>
          ))}
        </div>

        <div className="site-card mt-10 p-7" data-reveal>
          <p className="site-kicker text-[#1D4B37]">Our comparison rule</p>
          <h2 className="site-h2--sm mt-2 text-[#111614]">No competitor needs to lose for BlogPilot to be useful</h2>
          <p className="site-body mt-3 max-w-3xl text-muted-foreground">The goal is fit. Specialist tools can be better at a narrow task; BlogPilot is built around connecting research, execution, publishing, monetization, and measurement</p>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 pb-16 text-center sm:px-6 sm:pb-24">
        <div data-reveal>
          <h2 className="site-h2 mx-auto max-w-3xl text-[#111614]">Still deciding?</h2>
          <p className="site-body mx-auto mt-4 max-w-2xl text-[#666B66]">Try the free layer and inspect the product before committing to a paid workflow</p>
          <Link href="/free-tools" className="mt-7 inline-flex items-center justify-center gap-2 rounded-full bg-[#111614] px-7 py-3.5 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:bg-[#1D4B37]">Explore free tools <ArrowRight className="size-4" /></Link>
        </div>
      </section>
    </main>
  );
}
