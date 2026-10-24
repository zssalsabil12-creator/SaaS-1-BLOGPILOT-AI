import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, ExternalLink } from 'lucide-react';
import { notFound } from 'next/navigation';
import { absoluteUrl, SITE_NAME } from '@/lib/site';
import { GUIDES, getGuide, guideUrl } from '@/lib/guides';
import { PageMasthead } from '@/components/site/page-masthead';

export const dynamicParams = false;

export function generateStaticParams() {
  return GUIDES.map((guide) => ({ slug: guide.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const guide = getGuide(slug);
  if (!guide) return {};
  const url = guideUrl(guide.slug);
  return {
    title: guide.title,
    description: guide.description,
    alternates: { canonical: url },
    openGraph: {
      title: guide.title,
      description: guide.description,
      url,
      type: 'article',
      siteName: SITE_NAME,
    },
    twitter: {
      card: 'summary_large_image',
      title: guide.title,
      description: guide.description,
    },
  };
}

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const guide = getGuide(slug);
  if (!guide) notFound();

  const url = guideUrl(guide.slug);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        '@id': url + '#article',
        headline: guide.title,
        description: guide.description,
        datePublished: guide.updated,
        dateModified: guide.updated,
        mainEntityOfPage: { '@id': url },
        author: { '@type': 'Organization', name: SITE_NAME, url: absoluteUrl('/') },
        publisher: { '@type': 'Organization', name: SITE_NAME, url: absoluteUrl('/') },
      },
      {
        '@type': 'WebPage',
        '@id': url,
        url,
        name: guide.title,
        isPartOf: { '@id': absoluteUrl('/') + '#website' },
        inLanguage: 'en-US',
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: SITE_NAME, item: absoluteUrl('/') },
          { '@type': 'ListItem', position: 2, name: 'Guides', item: absoluteUrl('/guides') },
          { '@type': 'ListItem', position: 3, name: guide.title, item: url },
        ],
      },
    ],
  };

  return (
    <main className="mx-auto max-w-[1100px] px-5 pb-20 sm:px-8 lg:px-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div className="pt-10 sm:pt-14">
        <nav aria-label="Breadcrumb" className="text-sm text-[#75736A]">
          <Link href="/guides" className="transition-colors hover:text-[#14171A]">
            Guides
          </Link>
          <span className="mx-2" aria-hidden>
            /
          </span>
          <span>{guide.eyebrow}</span>
        </nav>
      </div>

      <PageMasthead
        dateline="BlogPilot AI"
        section={`${guide.eyebrow} · ${guide.readingTime}`}
        title={guide.title}
        lede={guide.intro}
        serif
      />

      <article className="ledger mt-10">
        {guide.sections.map((section, index) => (
          <section key={section.heading} className="py-8" data-reveal style={{ '--reveal-delay': `${Math.min(index, 6) * 60}ms` } as React.CSSProperties}>
            <h2 className="font-display text-[clamp(1.25rem,2.2vw,1.6rem)] font-semibold leading-[1.2] tracking-[-0.026em] text-[#14171A]">
              {section.heading}
            </h2>
            <div className="mt-4 space-y-4">
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph} className="site-body text-muted-foreground">{paragraph}</p>
              ))}
            </div>
            {section.bullets && (
              <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                {section.bullets.map((bullet) => (
                  <li key={bullet} className="rounded-2xl border border-border bg-muted/20 px-4 py-3 text-sm font-medium">{bullet}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </article>

      <section className="relative mt-8 overflow-hidden rounded-[28px] border border-[#111614]/15 bg-[#111614] p-7 text-white" data-reveal>
        <h2 className="site-h2--sm text-[#FFFFFF]">Turn the framework into a check</h2>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {guide.tools.map((tool) => (
            <Link key={tool.href} href={tool.href} className="group flex items-center justify-between rounded-2xl border border-white/15 bg-white/[0.06] px-4 py-3 text-sm font-semibold transition hover:border-[#E5C99A]/40 hover:bg-white/[0.1]">
              <span>{tool.label}</span>
              <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
            </Link>
          ))}
        </div>
      </section>

      <section className="site-card mt-8 p-7" data-reveal>
        <h2 className="site-card-title text-[#111614]">Primary sources used in this guide</h2>
        <ul className="mt-4 space-y-3">
          {guide.sources.map((source) => (
            <li key={source.href}>
              <a href={source.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm font-semibold transition-colors hover:text-[#1D4B37]">
                {source.label}
                <ExternalLink className="size-3.5" />
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-5 text-xs leading-6 text-muted-foreground">External guidance can change. BlogPilot updates this guide when material source guidance changes</p>
      </section>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/guides" className="inline-flex items-center gap-2 rounded-full border border-[#E2E3DE] bg-white px-5 py-3 text-sm font-semibold text-[#111614] transition hover:-translate-y-0.5 hover:bg-[#F7F7F4]"><ArrowLeft className="size-4" /> All guides</Link>
        <Link href="/free-tools" className="inline-flex items-center gap-2 rounded-full bg-[#111614] px-5 py-3 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-[#1D4B37]">Explore free tools <ArrowRight className="size-4" /></Link>
      </div>
    </main>
  );
}
