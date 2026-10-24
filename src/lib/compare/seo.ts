import type { Metadata } from 'next';
import { COMPARISONS } from '@/lib/compare/competitors';
import { absoluteUrl } from '@/lib/site';

export function compareMetadata(slug: string): Metadata {
  const facts = COMPARISONS[slug];
  if (!facts) throw new Error(`Unknown comparison: ${slug}`);
  const title = `BlogPilot vs ${facts.competitor}: Honest Comparison (2026)`;
  const description =
    `BlogPilot vs ${facts.competitor} compared fairly: what each does, where BlogPilot falls short, pricing facts, and which operator each fits. No hype, no scraped claims.`;
  const url = absoluteUrl(`/compare/${slug}`);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: 'article',
      siteName: 'BlogPilot AI',
    },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export function compareJsonLd(slug: string) {
  const facts = COMPARISONS[slug];
  if (!facts) throw new Error(`Unknown comparison: ${slug}`);
  const url = absoluteUrl(`/compare/${slug}`);
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: `BlogPilot AI vs ${facts.competitor}`,
      url,
      description: facts.competitorTagline,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'BlogPilot AI', item: absoluteUrl('/') },
        { '@type': 'ListItem', position: 2, name: `BlogPilot vs ${facts.competitor}`, item: url },
      ],
    },
  ];
}
