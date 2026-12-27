import { describe, expect, it } from 'vitest';
import { ALL_TOOLS, searchTools } from '@/lib/free-tools/tool-registry';
import { getToolCategoryPage, TOOL_CATEGORY_PAGES } from '@/components/free-tools/free-tool-category-page';
import { toolJsonLd } from '@/lib/free-tools/seo';
import { toolPageMetadata } from '@/lib/free-tools/tool-page';
import { compareMetadata } from '@/lib/compare/seo';
import { getGuide } from '@/lib/guides';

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
    expect(metadata.alternates?.canonical).toBe('https://blogpilotai.netlify.app/free-tools/geo-audit');
  });

  it('keeps public tool descriptions search-snippet friendly', () => {
    for (const tool of ALL_TOOLS) {
      const metadata = toolPageMetadata(tool.slug);
      expect(String(metadata.description || '').length).toBeLessThanOrEqual(158);
      expect(metadata.alternates?.canonical).toBe(`https://blogpilotai.netlify.app${tool.href}`);
    }
  });

  it('uses one canonical SoftwareApplication type for tool structured data', () => {
    const schema = toolJsonLd({
      name: 'SEO Page Audit',
      description: 'Audit a page for technical and on-page SEO signals.',
      url: 'https://blogpilotai.netlify.app/free-tools/seo-page-audit',
    });
    expect(schema['@type']).toBe('SoftwareApplication');
    expect(schema.isAccessibleForFree).toBe(true);
    expect(schema.mainEntityOfPage).toEqual({
      '@type': 'WebPage',
      '@id': 'https://blogpilotai.netlify.app/free-tools/seo-page-audit',
    });
  });


  it('gives the main free-tool hubs distinct search titles and substantive content', () => {
    for (const page of TOOL_CATEGORY_PAGES) {
      expect(page.seoTitle).toBeTruthy();
      expect((page.seoTitle ?? '').length).toBeLessThanOrEqual(55);
      expect(page.sections?.length).toBeGreaterThanOrEqual(3);
      expect(page.faqs?.length).toBeGreaterThanOrEqual(3);
    }

    const geo = getToolCategoryPage('geo-tools');
    const affiliate = getToolCategoryPage('affiliate-marketing-tools');
    expect(affiliate?.categories).toContain('affiliate');
    expect(affiliate?.keywords).toContain('affiliate ROI calculator');
    expect(affiliate?.faqs?.some((faq) => faq.question.includes('recurring'))).toBe(true);
    expect(geo?.seoTitle).toContain('GEO');
    expect(geo?.keywords).toContain('best GEO tools');
    expect(geo?.faqs?.length).toBeGreaterThanOrEqual(3);
    expect(geo?.sections?.some((section) => section.heading.includes('not the same as an AI citation'))).toBe(true);
    expect(geo?.sections?.some((section) => section.heading.includes('llms.txt'))).toBe(true);
    expect(geo?.faqs?.some((faq) => faq.question.includes('llms.txt'))).toBe(true);
  });

  it('uses unique, concise search titles for priority tools', () => {
    const slugs = [
      'geo-audit',
      'ai-citation-readiness',
      'ai-crawler-checker',
      'ai-content-structure',
      'ai-answer-optimizer',
      'geo-compare',
      'geo-score',
      'citation-source-checker',
      'entity-consistency',
      'seo-page-audit',
      'keyword-gap-analyzer',
      'pagespeed-insights',
      'page-speed-checker',
      'image-seo-analyzer',
      'sitemap-analyzer',
      'robots-txt-generator',
      'schema-markup-generator',
      'schema-validator',
      'seo-title-analyzer',
      'broken-link-checker',
      'llms-txt-generator',
      'affiliate-commission-calculator',
      'affiliate-roi-calculator',
      'affiliate-link-checker',
    ];
    const priorityTools = slugs.map((slug) => ALL_TOOLS.find((tool) => tool.slug === slug));
    expect(priorityTools.every((tool) => Boolean(tool?.seoTitle?.trim()))).toBe(true);
    expect(priorityTools.every((tool) => Boolean(tool?.seoDescription?.trim()))).toBe(true);
    expect(priorityTools.every((tool) => Boolean(tool?.searchTerms?.length))).toBe(true);

    const titles = slugs.map((slug) => String(toolPageMetadata(slug).title));
    const descriptions = slugs.map((slug) => String(toolPageMetadata(slug).description));
    expect(new Set(titles).size).toBe(slugs.length);
    expect(titles.every((title) => title.length <= 45)).toBe(true);
    expect(descriptions.every((description) => description.length <= 158)).toBe(true);
  });

  it('targets evidence-backed primary keyword clusters on key free tools', () => {
    const targets = [
      ['seo-page-audit', 'free seo audit tool'],
      ['geo-audit', 'free geo audit tool'],
      ['ai-citation-readiness', 'ai search citation checker'],
      ['ai-crawler-checker', 'ai crawler access checker'],
      ['keyword-gap-analyzer', 'keyword gap analysis tool'],
      ['internal-link-finder', 'internal link building tool'],
      ['schema-markup-generator', 'json ld schema generator'],
      ['sitemap-analyzer', 'xml sitemap checker'],
      ['robots-txt-generator', 'robots txt generator'],
      ['schema-validator', 'json ld validator'],
      ['affiliate-commission-calculator', 'affiliate commission calculator'],
      ['affiliate-roi-calculator', 'affiliate ROI calculator'],
      ['affiliate-link-checker', 'affiliate link checker'],
    ] as const;

    for (const [slug, primaryTerm] of targets) {
      const tool = ALL_TOOLS.find((candidate) => candidate.slug === slug);
      expect(tool, slug).toBeDefined();
      expect(tool?.seoTitle?.trim(), slug).toBeTruthy();
      expect(tool?.seoTitle?.length ?? 999, slug).toBeLessThanOrEqual(45);
      expect(tool?.seoDescription?.length ?? 999, slug).toBeLessThanOrEqual(158);
      expect(tool?.searchTerms, slug).toContain(primaryTerm);

      const metadata = toolPageMetadata(slug);
      expect(String(metadata.title), slug).toBe(tool?.seoTitle);
      expect(String(metadata.description).length, slug).toBeLessThanOrEqual(158);
    }
  });

  it('matches natural-language aliases in the free-tools search helper', () => {
    expect(searchTools('xml sitemap checker').some((tool) => tool.slug === 'sitemap-analyzer')).toBe(true);
    expect(searchTools('internal link building tool').some((tool) => tool.slug === 'internal-link-finder')).toBe(true);
    expect(searchTools('recurring affiliate commission calculator').some((tool) => tool.slug === 'affiliate-commission-calculator')).toBe(true);
    expect(searchTools('affiliate marketing ROI calculator').some((tool) => tool.slug === 'affiliate-roi-calculator')).toBe(true);
    expect(searchTools('affiliate redirect checker').some((tool) => tool.slug === 'affiliate-link-checker')).toBe(true);
  });

  it('matches precise aliases for AI crawler and internal-link tools', () => {
    expect(searchTools('oai-searchbot robots txt').some((tool) => tool.slug === 'ai-crawler-checker')).toBe(true);
    expect(searchTools('internal link finder for seo').some((tool) => tool.slug === 'internal-link-finder')).toBe(true);
    expect(searchTools('json-ld schema generator online').some((tool) => tool.slug === 'schema-markup-generator')).toBe(true);
  });

  it('matches practical PageSpeed and metadata-checker search aliases', () => {
    expect(searchTools('core web vitals test').some((tool) => tool.slug === 'pagespeed-insights')).toBe(true);
    expect(searchTools('website response time checker').some((tool) => tool.slug === 'page-speed-checker')).toBe(true);
    expect(searchTools('seo title checker').some((tool) => tool.slug === 'seo-title-analyzer')).toBe(true);
  });

  it('matches search aliases for AI writing and core SEO utilities', () => {
    const targets = [
      ['detect ai generated text', 'ai-content-detector'],
      ['paraphrasing tool', 'ai-rewriter'],
      ['article summarizer', 'ai-summarizer'],
      ['writing tone checker', 'ai-tone-analyzer'],
      ['content gap analysis tool', 'content-opportunity-analyzer'],
      ['meta description generator', 'meta-tag-generator'],
      ['google search result preview', 'serp-snippet-preview'],
      ['anchor text checker', 'anchor-text-analyzer'],
      ['h1 h2 checker', 'heading-structure-analyzer'],
      ['keyword frequency checker', 'keyword-density'],
      ['flesch kincaid calculator', 'readability-analyzer'],
      ['faqpage json ld generator', 'faq-schema-generator'],
      ['blogposting schema generator', 'article-schema-generator'],
      ['breadcrumblist json ld', 'breadcrumb-schema-generator'],
    ] as const;

    for (const [query, slug] of targets) {
      expect(searchTools(query).some((tool) => tool.slug === slug), query).toBe(true);
    }
  });

  it('matches aliases for indexing, entity, sharing, redirect, and campaign tools', () => {
    const targets = [
      ['submit url to indexnow', 'indexnow-pinger'],
      ['google index status checker', 'index-status-checker'],
      ['knowledge graph generator', 'ai-entity-graph'],
      ['seo slug generator', 'url-slug-generator'],
      ['open graph checker', 'open-graph-preview'],
      ['301 redirect checker', 'redirect-checker'],
      ['security headers checker', 'http-header-checker'],
      ['campaign url builder', 'utm-builder'],
      ['email subject line tester', 'email-subject-grader'],
    ] as const;

    for (const [query, slug] of targets) {
      expect(searchTools(query).some((tool) => tool.slug === slug), query).toBe(true);
    }
  });

  it('keeps custom SEO titles unique across the tool library', () => {
    const titles = ALL_TOOLS.map((tool) => tool.seoTitle?.trim().toLowerCase()).filter(Boolean);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it('uses cautious copy for AI detection, IndexNow, and indexing visibility', () => {
    const detector = ALL_TOOLS.find((tool) => tool.slug === 'ai-content-detector');
    const indexNow = ALL_TOOLS.find((tool) => tool.slug === 'indexnow-pinger');
    const indexStatus = ALL_TOOLS.find((tool) => tool.slug === 'index-status-checker');
    const utm = ALL_TOOLS.find((tool) => tool.slug === 'utm-builder');

    expect(detector?.seoDescription?.toLowerCase()).toContain('not proof of authorship');
    expect(indexNow?.description.toLowerCase()).toContain('does not guarantee indexing');
    expect(indexStatus?.description.toLowerCase()).toContain('serp check');
    expect(utm?.description.toLowerCase()).not.toContain('tracker');
  });

  it('exposes the llms.txt generator with accurate metadata and search aliases', () => {
    const tool = ALL_TOOLS.find((candidate) => candidate.slug === 'llms-txt-generator');
    expect(tool).toBeDefined();
    expect(tool?.seoTitle).toBe('Free llms.txt Generator & Validator');
    expect(tool?.seoDescription?.toLowerCase()).toContain('no ranking');
    expect(searchTools('llms txt validator').some((candidate) => candidate.slug === 'llms-txt-generator')).toBe(true);
    expect(toolPageMetadata('llms-txt-generator').alternates?.canonical).toBe('https://blogpilotai.netlify.app/free-tools/llms-txt-generator');
  });

  it('keeps SEO and GEO hubs aligned to the highest-priority keyword clusters', () => {
    const seo = getToolCategoryPage('seo-tools');
    const geo = getToolCategoryPage('geo-tools');
    expect(seo?.keywords).toContain('free SEO tools');
    expect(seo?.keywords).toContain('website SEO audit tool');
    expect(geo?.keywords).toContain('AI search visibility tools');
    expect(geo?.keywords).toContain('generative engine optimization tools');
    expect(geo?.keywords).toContain('llms.txt generator');
  });

  it('publishes a GEO comparison guide that links only to existing free tools', () => {
    const guide = getGuide('best-geo-tools');
    expect(guide).toBeDefined();
    expect(guide?.title).toContain('Best GEO Tools');
    expect(guide?.description).toContain('AI search visibility');
    expect(guide?.sections.length).toBeGreaterThanOrEqual(7);
    for (const tool of guide?.tools ?? []) {
      expect(ALL_TOOLS.some((candidate) => candidate.href === tool.href)).toBe(true);
    }
  });

  it('does not duplicate the BlogPilot brand inside comparison title data', () => {
    const metadata = compareMetadata('blogpilot-vs-semrush');
    expect(metadata.title).toBe('BlogPilot vs Semrush: Honest Comparison (2026)');
    expect(String(metadata.title)).not.toContain('BlogPilot AI vs');
  });
});
