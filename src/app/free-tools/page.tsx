import { Metadata } from 'next';
import { freeToolMetadata, breadcrumbJsonLd } from '@/lib/free-tools/seo';
import { absoluteUrl } from '@/lib/site';
import { ToolsHub } from '@/components/free-tools/tools-hub';

export const metadata: Metadata = freeToolMetadata({
  title: 'Free SEO Tools for Website Audits, Keywords & AI Search',
  titleSuffix: '',
  description: 'Explore 49 free SEO and GEO tools for website audits, keyword gaps, technical SEO, AI search readiness, and content optimization. No signup for basic use.',
  path: '/free-tools',
  openGraphTitle: '49 Free SEO & GEO Tools for Websites — BlogPilot AI',
  openGraphDescription: 'Audit pages, find keyword gaps, inspect technical SEO, and review AI-search readiness with BlogPilot’s free tool collection.',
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
            description: 'A suite of free SEO, GEO, AI-search, content, technical, and structured-data tools for publishers and marketers',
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
