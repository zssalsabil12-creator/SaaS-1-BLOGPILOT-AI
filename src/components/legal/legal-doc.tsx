import type { ReactNode } from 'react';
import Link from 'next/link';
import { absoluteUrl } from '@/lib/site';
import { LegalNav } from '@/components/legal/legal-nav';
import { PageMasthead } from '@/components/site/page-masthead';

export type LegalSub = {
  title: string;
  body?: string;
  list?: string[];
};

export type LegalSection = {
  title: string;
  body?: string;
  list?: string[];
  subs?: LegalSub[];
};

type LegalDocProps = {
  currentPath: string;
  breadcrumb: string;
  kicker: string;
  title: string;
  lede: string;
  updated: string;
  jsonLdName: string;
  description: string;
  intro?: ReactNode;
  sections: LegalSection[];
  footerNote?: string;
  contactCard?: { title: string; body: ReactNode };
};

function SubList({ items }: { items: string[] }) {
  return (
    <ul className="mt-3 space-y-2">
      {items.map((item) => (
        <li key={item} className="flex gap-3 text-sm leading-6 text-[#4A504C]">
          <span className="mt-2 size-1.5 shrink-0 rounded-full bg-[#1D4B37]" aria-hidden="true" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function SectionBody({ body, list }: { body?: string; list?: string[] }) {
  if (!body && !list) return null;
  // Bodies may carry multiple paragraphs separated by a blank line.
  const paragraphs = body ? body.split('\n\n').map((p) => p.trim()).filter(Boolean) : [];
  return (
    <>
      {paragraphs.map((paragraph, index) => (
        <p key={index} className="site-body mt-3 max-w-[72ch] text-[#4A504C]">
          {paragraph}
        </p>
      ))}
      {list ? <SubList items={list} /> : null}
    </>
  );
}

/**
 * LegalDoc — the frame for the long-form public documents: about, privacy,
 * terms, cookies, and refunds.
 *
 * The documents read as a ledger: a dateline, a title, and then the sections
 * as hairline-separated entries on the table — not a stack of boxes. A legal
 * page is a document, and a document is not a set of cards.
 */
export function LegalDoc({
  currentPath,
  breadcrumb,
  kicker,
  title,
  lede,
  updated,
  jsonLdName,
  description,
  intro,
  sections,
  footerNote,
  contactCard,
}: LegalDocProps) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: jsonLdName,
    url: absoluteUrl(currentPath),
    description,
  };

  return (
    <main className="mx-auto max-w-[1100px] px-5 pb-20 sm:px-8 lg:px-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <div className="pt-10 sm:pt-14">
        <nav aria-label="Breadcrumb" className="text-sm text-[#75736A]">
          <Link href="/" className="transition-colors hover:text-[#14171A]">
            BlogPilot AI
          </Link>
          <span className="mx-2" aria-hidden>
            /
          </span>
          <span>{breadcrumb}</span>
        </nav>
      </div>

      <PageMasthead
        dateline="BlogPilot AI"
        section={updated}
        title={title}
        lede={lede}
        serif
      />

      <LegalNav currentPath={currentPath} />

      {intro ? (
        <div className="mt-8 border-l-2 border-[#1D4B37]/35 pl-5" data-reveal>
          <div className="site-body space-y-3 text-[#43443D]">{intro}</div>
        </div>
      ) : null}

      <div className="ledger mt-10">
        {sections.map((section, index) => (
          <section
            key={section.title}
            className="py-8"
            data-reveal
            style={{ '--reveal-delay': `${Math.min(index, 6) * 40}ms` } as React.CSSProperties}
          >
            <h2 className="font-display text-[clamp(1.25rem,2.2vw,1.6rem)] font-semibold leading-[1.2] tracking-[-0.026em] text-[#14171A]">
              {section.title}
            </h2>
            <SectionBody body={section.body} list={section.list} />
            {section.subs?.map((sub) => (
              <div key={sub.title} className="mt-6 border-t border-[#E2E3DE] pt-5">
                <h3 className="site-kicker text-[#8F5A14]">{sub.title}</h3>
                <SectionBody body={sub.body} list={sub.list} />
              </div>
            ))}
          </section>
        ))}
      </div>

      {contactCard ? (
        <div className="site-card mt-10 p-7" data-reveal>
          <h2 className="site-card-title text-[#111614]">{contactCard.title}</h2>
          <div className="site-body mt-2 text-[#4A504C]">{contactCard.body}</div>
        </div>
      ) : null}

      {footerNote ? (
        <p className="mt-8 text-xs leading-6 text-[#75736A]">{footerNote}</p>
      ) : null}
    </main>
  );
}
