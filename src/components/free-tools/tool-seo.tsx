import { toolStructuredData } from '@/lib/free-tools/tool-page';
import { ALL_TOOLS } from '@/lib/free-tools/tool-registry';
import { ToolAnalytics } from '@/components/free-tools/tool-analytics';
import { ToolErrorBoundary } from '@/components/free-tools/tool-error-boundary';
import { RelatedTools } from '@/components/free-tools/tool-result-cta';
import { ToolSeoContent } from '@/components/free-tools/tool-seo-content';

/**
 * Server component that injects per-tool structured data (SoftwareApplication +
 * BreadcrumbList JSON-LD), uniform funnel analytics (tool_view), a
 * category-level error boundary, and the unified RelatedTools block at a
 * consistent bottom position. Client tool pages stay untouched.
 */
export function ToolSeo({ slug, children }: { slug: string; children: React.ReactNode }) {
  const graphs = toolStructuredData(slug);
  const category = ALL_TOOLS.find((t) => t.slug === slug)?.category;
  return (
    <>
      {graphs.map((graph, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(graph) }}
        />
      ))}
      <ToolAnalytics slug={slug} />
      <ToolErrorBoundary>
        {children}
        <ToolSeoContent slug={slug} />
        {category && <RelatedTools tool={slug} category={category} />}
      </ToolErrorBoundary>
    </>
  );
}
