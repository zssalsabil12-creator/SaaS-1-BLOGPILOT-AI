import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/site';
import { ALL_TOOLS } from '@/lib/free-tools/tool-registry';
import { COMPARISON_SLUGS } from '@/lib/compare/competitors';
import { TOOL_CATEGORY_PAGES } from '@/components/free-tools/free-tool-category-page';
import { GUIDES } from '@/lib/guides';

const TOOL_SUB_PAGES = [
  '/free-tools/content-opportunity-analyzer/keyword-research',
  '/free-tools/content-opportunity-analyzer/competitor-analysis',
  '/free-tools/content-opportunity-analyzer/beat-top-10',
];


export default function sitemap(): MetadataRoute.Sitemap {
  const base = getSiteUrl();
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: 'weekly', priority: 1 },
    { url: `${base}/features`, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${base}/free-tools`, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/pricing`, changeFrequency: 'monthly', priority: 0.85 },
    { url: `${base}/guides`, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${base}/compare`, changeFrequency: 'monthly', priority: 0.75 },
    { url: `${base}/faq`, changeFrequency: 'monthly', priority: 0.65 },
    { url: `${base}/contact`, changeFrequency: 'yearly', priority: 0.45 },
    { url: `${base}/about`, changeFrequency: 'yearly', priority: 0.5 },
    { url: `${base}/methodology`, changeFrequency: 'yearly', priority: 0.7 },
    { url: `${base}/site-map`, changeFrequency: 'monthly', priority: 0.35 },
    { url: `${base}/cookies`, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${base}/privacy`, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${base}/terms`, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${base}/refund-policy`, changeFrequency: 'yearly', priority: 0.2 },
  ];

  const toolRoutes: MetadataRoute.Sitemap = ALL_TOOLS.map((tool) => ({
    url: `${base}${tool.href}`,
    changeFrequency: 'monthly' as const,
    priority: tool.featured ? 0.8 : 0.7,
  }));

  const subRoutes: MetadataRoute.Sitemap = TOOL_SUB_PAGES.map((path) => ({
    url: `${base}${path}`,
    changeFrequency: 'monthly' as const,
    priority: 0.6,
  }));

  const categoryRoutes: MetadataRoute.Sitemap = TOOL_CATEGORY_PAGES.map((page) => ({
    url: `${base}/free-tools/${page.slug}`,
    changeFrequency: 'monthly' as const,
    priority: 0.75,
  }));

  const compareRoutes: MetadataRoute.Sitemap = COMPARISON_SLUGS.map((slug) => ({
    url: `${base}/compare/${slug}`,
    changeFrequency: 'monthly' as const,
    priority: 0.6,
  }));

  const guideRoutes: MetadataRoute.Sitemap = GUIDES.map((guide) => ({
    url: `${base}/guides/${guide.slug}`,
    // Only publish lastModified when the content registry supplies a real edit date.
    lastModified: new Date(guide.updated),
    changeFrequency: 'monthly' as const,
    priority: 0.78,
  }));

  return [...staticRoutes, ...categoryRoutes, ...toolRoutes, ...subRoutes, ...compareRoutes, ...guideRoutes];
}
