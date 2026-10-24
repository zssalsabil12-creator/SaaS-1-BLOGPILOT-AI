import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, BookOpen, Clock3 } from 'lucide-react';
import { absoluteUrl } from '@/lib/site';
import { GUIDES } from '@/lib/guides';
import { PageMasthead } from '@/components/site/page-masthead';

export const metadata: Metadata = {
  title: 'SEO & GEO Guides — Rank in Google & AI Search',
  description: 'Evidence-first guides for technical SEO, keyword research, AI article writing, content briefs, GEO and AI citations — with steps you can check',
  alternates: { canonical: absoluteUrl('/guides') },
  openGraph: {
    title: 'SEO & GEO Guides — Rank in Google & AI Search',
    description: 'Evidence-first guides for technical SEO, keyword research, AI article writing, content briefs, GEO and AI citations — with steps you can check',
    type: 'website',
    url: absoluteUrl('/guides'),
    siteName: 'BlogPilot AI',
  },
};

export default function GuidesPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: 'BlogPilot AI SEO & GEO Guides',
        description: 'Evidence-first guides for technical SEO, keyword research, AI article writing, content briefs, GEO and AI citations',
        url: absoluteUrl('/guides'),
      },
      {
        '@type': 'ItemList',
        name: 'SEO & GEO Guides',
        numberOfItems: GUIDES.length,
        itemListElement: GUIDES.map((guide, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: guide.title,
          url: absoluteUrl('/guides/' + guide.slug),
        })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'BlogPilot AI', item: absoluteUrl('/') },
          { '@type': 'ListItem', position: 2, name: 'Guides', item: absoluteUrl('/guides') },
        ],
      },
    ],
  };

  return (
    <main className="relative overflow-hidden">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <PageMasthead
        dateline="BlogPilot AI"
        section="Guides"
        title="Guides for building search visibility that survives the shift to AI"
        lede="Practical guidance for SEO, GEO, technical launch readiness, keyword opportunities, and AI citation visibility — grounded in current documentation and real publishing workflows"
        actions={
          <Link href="/free-tools" className="site-action">
            Explore free tools <ArrowRight className="size-4" />
          </Link>
        }
      />

      <section className="mx-auto max-w-[1280px] px-5 py-16 sm:px-8 lg:px-10 sm:py-24">
        <div className="grid gap-5 md:grid-cols-2">
          {GUIDES.map((guide, index) => (
            <article key={guide.slug} className="site-card group p-7 hover:border-[#1D4B37]/30 hover:shadow-[0_28px_60px_-34px_rgba(18,51,62,.3)]" data-reveal data-tilt style={{ '--reveal-delay': `${Math.min(index, 5) * 80}ms` } as React.CSSProperties}>
              <div className="flex items-center justify-between gap-4">
                <span className="site-kicker rounded-full bg-[#E7EDE8] px-3 py-1 text-[#1D4B37]">{guide.eyebrow}</span>
                <span className="site-kicker inline-flex items-center gap-1 text-muted-foreground"><Clock3 className="size-3.5" />{guide.readingTime}</span>
              </div>
              <h2 className="site-h3 mt-6 text-[#111614]">{guide.title}</h2>
              <p className="site-body mt-3 text-[#666B66]">{guide.description}</p>
              <Link href={'/guides/' + guide.slug} className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-[#1D4B37] transition group-hover:gap-3">Read guide <ArrowRight className="size-4 transition group-hover:translate-x-0.5" /></Link>
            </article>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 pb-16 text-center sm:px-6 sm:pb-24">
        <div data-reveal>
          <span className="icon-tile mx-auto size-12"><BookOpen className="size-5" /></span>
          <h2 className="site-h2 mx-auto mt-6 max-w-3xl text-[#111614]">Learn first. Then run the checks</h2>
          <p className="site-body mx-auto mt-3 max-w-2xl text-[#666B66]">Each guide connects to the free tools that can turn the recommendation into an observable check</p>
          <Link href="/free-tools" className="mt-7 inline-flex items-center justify-center rounded-full bg-[#111614] px-6 py-3.5 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:bg-[#1D4B37]">Explore free tools</Link>
        </div>
      </section>
    </main>
  );
}
