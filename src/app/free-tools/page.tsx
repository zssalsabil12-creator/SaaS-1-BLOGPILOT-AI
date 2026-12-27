import { Metadata } from 'next';
import { freeToolMetadata, breadcrumbJsonLd } from '@/lib/free-tools/seo';
import { absoluteUrl } from '@/lib/site';
import { ToolsHub } from '@/components/free-tools/tools-hub';

export const metadata: Metadata = freeToolMetadata({
  title: 'Free SEO Tools for Websites & GEO',
  titleSuffix: '',
  description: 'Explore 53 free SEO, GEO, and affiliate marketing tools for website audits, keyword research, commission estimates, and AI-search readiness. No signup for basic use.',
  path: '/free-tools',
  openGraphTitle: '53 Free SEO, GEO & Affiliate Marketing Tools — BlogPilot AI',
  openGraphDescription: 'Audit pages, find keyword gaps, compare affiliate commissions, measure campaign ROI, check affiliate links, and review technical SEO and AI-search readiness with BlogPilot’s free tool collection.',
});

const breadcrumbs = breadcrumbJsonLd([
  { name: 'BlogPilot AI', url: absoluteUrl('/') },
  { name: 'Free SEO & GEO Tools', url: absoluteUrl('/free-tools') },
]);

export default function FreeToolsPage() {
  return (
    <>
      <ToolsHub />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            '@id': absoluteUrl('/free-tools') + '#collection',
            name: 'Free SEO, GEO & AI Search Tools',
            description: 'A suite of free SEO, GEO, affiliate marketing, AI-search, content, technical, and structured-data tools for publishers and marketers',
            url: absoluteUrl('/free-tools'),
            provider: {
              '@type': 'Organization',
              name: 'BlogPilot AI',
              url: absoluteUrl('/'),
            },
          }),
        }}
      />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }} />
    </>
  );
}
