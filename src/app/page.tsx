import type { Metadata } from 'next';
import { LandingWorld } from '@/components/landing/world/landing-world';
import { PLANS } from '@/lib/billing';
import { ALL_TOOLS } from '@/lib/free-tools/tool-registry';
import { absoluteUrl } from '@/lib/site';

const FEATURED_TOOL_SLUGS = [
  'seo-page-audit',
  'keyword-gap-analyzer',
  'geo-audit',
  'page-speed-checker',
  'ai-entity-graph',
  'internal-link-finder',
] as const;

const featuredTools = FEATURED_TOOL_SLUGS.map((slug) => ALL_TOOLS.find((tool) => tool.slug === slug))
  .filter((tool): tool is (typeof ALL_TOOLS)[number] => Boolean(tool))
  .map((tool) => ({
    slug: tool.slug,
    title: tool.title,
    description: tool.description,
    href: tool.href,
  }));

const plans = PLANS.map((plan) => ({
  id: plan.id,
  name: plan.name,
  priceMonthly: plan.priceMonthly,
  description: plan.description,
  maxSites: plan.maxSites,
  creditsPerMonth: plan.creditsPerMonth,
  autoPublish: plan.autoPublish,
}));

/**
 * The copyright year is resolved here, on the server, and serialized down as
 * a plain number. Reading the clock inside a client render would make the
 * server and browser disagree at a year boundary — a hydration mismatch.
 */
const copyrightYear = new Date().getFullYear();

const HOME_TITLE =
  'AI SEO Platform for Organic Traffic, Affiliate Sites & Free SEO Tools | BlogPilot';

const HOME_DESCRIPTION =
  'Start free — no credit card. Use 49 free SEO tools, research keywords, write AI articles, embed affiliate links, publish to WordPress, and grow organic traffic with GEO and AI-search visibility.';

const homeJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'BlogPilot',
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'Web',
  description: HOME_DESCRIPTION,
  url: absoluteUrl('/'),
  offers: [
    {
      '@type': 'Offer',
      name: 'Free',
      price: '0',
      priceCurrency: 'USD',
      description: 'Free plan forever — 10 AI credits, 1 site, 49 free SEO tools',
    },
    {
      '@type': 'Offer',
      name: 'Starter',
      price: '29',
      priceCurrency: 'USD',
      description: 'Starter plan — 50 credits, 3 sites',
    },
    {
      '@type': 'Offer',
      name: 'Pro',
      price: '79',
      priceCurrency: 'USD',
      description: 'Pro plan — 200 credits, 15 sites, autopilot WordPress publishing',
    },
    {
      '@type': 'Offer',
      name: 'Agency',
      price: '199',
      priceCurrency: 'USD',
      description: 'Agency plan — 2,000 credits, unlimited sites, autopilot publishing',
    },
  ],
  featureList: [
    'keyword research',
    'AI content writing',
    'technical SEO audits',
    'GEO and AI-citation readiness',
    'affiliate link tracking',
    'organic traffic analytics',
    'WordPress autopilot publishing',
    'rank tracking and decay detection',
  ],
  isAccessibleForFree: true,
  screenshot: absoluteUrl('/opengraph-image'),
};

export const metadata: Metadata = {
  title: { absolute: HOME_TITLE },
  description: HOME_DESCRIPTION,
  alternates: { canonical: '/' },
  keywords: [
    'AI SEO platform',
    'organic traffic',
    'free SEO tools',
    'keyword research',
    'affiliate links',
    'GEO',
    'generative engine optimization',
    'AI search visibility',
    'WordPress publishing',
    'content writing AI',
    'rank tracking',
    'site audit',
  ],
  openGraph: {
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    type: 'website',
    url: absoluteUrl('/'),
    siteName: 'BlogPilot AI',
    images: [{ url: absoluteUrl('/opengraph-image'), width: 1200, height: 630, alt: 'BlogPilot — AI SEO platform for organic traffic' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    images: [absoluteUrl('/opengraph-image')],
  },
};

export default function HomePage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(homeJsonLd) }} />
      <LandingWorld tools={featuredTools} plans={plans} year={copyrightYear} toolCount={ALL_TOOLS.length} />
    </>
  );
}
