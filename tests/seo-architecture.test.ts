import { describe, expect, it } from 'vitest';
import { ALL_TOOLS } from '@/lib/free-tools/tool-registry';
import { getToolCategoryPage, TOOL_CATEGORY_PAGES } from '@/components/free-tools/free-tool-category-page';
import { toolJsonLd } from '@/lib/free-tools/seo';
import { toolPageMetadata } from '@/lib/free-tools/tool-page';
import { compareMetadata } from '@/lib/compare/seo';

describe('SEO architecture', () => {
  it('keeps topic-hub slugs unique and mapped to real tools', () => {
    expect(new Set(TOOL_CATEGORY_PAGES.map((page) => page.slug)).size).toBe(TOOL_CATEGORY_PAGES.length);
    for (const page of TOOL_CATEGORY_PAGES) {
      const config = getToolCategoryPage(page.slug);
      expect(config).toBeDefined();
      expect(page.description.length).toBeGreaterThan(80);
      expect(ALL_TOOLS.filter((tool) => page.categories.includes(tool.category)).length).toBeGreaterThan(0);
    }
  });

  it('creates canonical metadata for tool routes', () => {
    const metadata = toolPageMetadata('geo-audit');
    expect(metadata.alternates?.canonical).toBe('https://blogpilot.ai/free-tools/geo-audit');
  });

  it('keeps public tool descriptions search-snippet friendly', () => {
    for (const tool of ALL_TOOLS) {
      const metadata = toolPageMetadata(tool.slug);
      expect(String(metadata.description || '').length).toBeLessThanOrEqual(158);
      expect(metadata.alternates?.canonical).toBe(`https://blogpilot.ai${tool.href}`);
    }
  });

  it('uses one canonical SoftwareApplication type for tool structured data', () => {
    const schema = toolJsonLd({
      name: 'SEO Page Audit',
      description: 'Audit a page for technical and on-page SEO signals.',
      url: 'https://blogpilot.ai/free-tools/seo-page-audit',
    });
    expect(schema['@type']).toBe('SoftwareApplication');
    expect(schema.isAccessibleForFree).toBe(true);
    expect(schema.mainEntityOfPage).toEqual({
      '@type': 'WebPage',
      '@id': 'https://blogpilot.ai/free-tools/seo-page-audit',
    });
  });

  it('does not duplicate the BlogPilot brand inside comparison title data', () => {
    const metadata = compareMetadata('blogpilot-vs-semrush');
    expect(metadata.title).toBe('BlogPilot vs Semrush: Honest Comparison (2026)');
    expect(String(metadata.title)).not.toContain('BlogPilot AI vs');
  });
});
