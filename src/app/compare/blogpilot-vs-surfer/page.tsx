import type { Metadata } from 'next';
import { ComparePage } from '@/components/compare/compare-template';
import { COMPARISONS } from '@/lib/compare/competitors';
import { compareMetadata, compareJsonLd } from '@/lib/compare/seo';

export const metadata: Metadata = compareMetadata('blogpilot-vs-surfer');

export default function Page() {
  const facts = COMPARISONS['blogpilot-vs-surfer'];
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(compareJsonLd('blogpilot-vs-surfer')) }} />
      <ComparePage facts={facts} />
    </>
  );
}
