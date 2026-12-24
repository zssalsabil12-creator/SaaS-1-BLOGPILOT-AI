import type { Metadata } from 'next';
import { SITE_NAME, absoluteUrl } from '@/lib/site';

function trimDescription(value: string, max = 158): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const clipped = clean.slice(0, max - 1);
  const boundary = clipped.lastIndexOf(' ');
  return `${(boundary > 110 ? clipped.slice(0, boundary) : clipped).trim()}…`;
}

export function freeToolMetadata(opts: {
  title: string;
  description: string;
  path: string;
  openGraphTitle?: string;
  openGraphDescription?: string;
  /** Override the default individual-tool suffix. Use an empty string for hubs. */
  titleSuffix?: string;
}): Metadata {
  const url = absoluteUrl(opts.path);
  const description = trimDescription(opts.description);
  const title = `${opts.title}${opts.titleSuffix ?? ' — Free Tool'}`;
  return {
    // Root layout applies the "%s | BlogPilot AI" template — do not
    // include the brand name here or it will be duplicated.
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: opts.openGraphTitle || title,
      description: trimDescription(opts.openGraphDescription || description),
      type: 'website',
      url,
      siteName: SITE_NAME,
    },
    twitter: {
      card: 'summary_large_image',
      title: opts.openGraphTitle || title,
      description,
    },
  };
}

export function toolJsonLd(tool: {
  name: string;
  description: string;
  url: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: tool.name,
    description: tool.description,
    url: tool.url,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': tool.url,
    },
    applicationCategory: 'BusinessApplication',
    applicationSubCategory: 'SEO and marketing tool',
    operatingSystem: 'Web',
    browserRequirements: 'Requires JavaScript',
    isAccessibleForFree: true,
    featureList: [
      'Browser-based analysis',
      'Actionable SEO diagnostics',
      'No account required for basic public use',
    ],
    offers: {
      '@type': 'Offer',
      price: 0,
      priceCurrency: 'USD',
    },
    publisher: {
      '@type': 'Organization',
      name: SITE_NAME,
      url: absoluteUrl('/'),
    },
  };
}

export function faqJsonLd(faqs: Array<{ question: string; answer: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  };
}

export function breadcrumbJsonLd(items: Array<{ name: string; url: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  };
}
