import { Metadata } from 'next';
import { freeToolMetadata, breadcrumbJsonLd } from '@/lib/free-tools/seo';
import { absoluteUrl } from '@/lib/site';
import { ToolsHub } from '@/components/free-tools/tools-hub';

export const metadata: Metadata = freeToolMetadata({
  title: 'Free SEO, GEO & AI Search Tools',
  description: 'Research keywords, optimize SEO, analyze AI-search readiness, check citations, entities, crawlers, content structure, and more — all free, no signup required',
  path: '/free-tools',
  openGraphTitle: 'Free SEO, GEO & AI Search Tools — BlogPilot AI',
  openGraphDescription: 'Free SEO and GEO tools for AI-search readiness, citations, entities, crawlers, content structure, keywords, and technical SEO.',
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
