import type { Metadata } from 'next';
import { ComparePage } from '@/components/compare/compare-template';
import { COMPARISONS } from '@/lib/compare/competitors';
import { compareMetadata, compareJsonLd } from '@/lib/compare/seo';

export const metadata: Metadata = compareMetadata('blogpilot-vs-semrush');

export default function Page() {
  const facts = COMPARISONS['blogpilot-vs-semrush'];
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(compareJsonLd('blogpilot-vs-semrush')) }} />
      <ComparePage facts={facts} />
    </>
  );
}
