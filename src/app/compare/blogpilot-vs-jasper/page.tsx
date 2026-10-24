import type { Metadata } from 'next';
import { ComparePage } from '@/components/compare/compare-template';
import { COMPARISONS } from '@/lib/compare/competitors';
import { compareMetadata, compareJsonLd } from '@/lib/compare/seo';

export const metadata: Metadata = compareMetadata('blogpilot-vs-jasper');

export default function BlogPilotVsJasperPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(compareJsonLd('blogpilot-vs-jasper')) }} />
      <ComparePage facts={COMPARISONS['blogpilot-vs-jasper']} />
    </>
  );
}
