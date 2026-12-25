import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/site';
import { ALL_TOOLS } from '@/lib/free-tools/tool-registry';
import { COMPARISON_SLUGS } from '@/lib/compare/competitors';
import { TOOL_CATEGORY_PAGES } from '@/components/free-tools/free-tool-category-page';

const TOOL_SUB_PAGES = [
  '/free-tools/content-opportunity-analyzer/keyword-research',
  '/free-tools/content-opportunity-analyzer/competitor-analysis',
  '/free-tools/content-opportunity-analyzer/beat-top-10',
];

const lastModified = new Date();

export default function sitemap(): MetadataRoute.Sitemap {
  const base = getSiteUrl();
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${base}/`, lastModified, changeFrequency: 'weekly', priority: 1 },
    { url: `${base}/features`, lastModified, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${base}/free-tools`, lastModified, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/pricing`, lastModified, changeFrequency: 'monthly', priority: 0.85 },
    { url: `${base}/guides`, lastModified, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${base}/compare`, lastModified, changeFrequency: 'monthly', priority: 0.75 },
    { url: `${base}/faq`, lastModified, changeFrequency: 'monthly', priority: 0.65 },
    { url: `${base}/contact`, lastModified, changeFrequency: 'yearly', priority: 0.45 },
    { url: `${base}/about`, lastModified, changeFrequency: 'yearly', priority: 0.5 },
    { url: `${base}/methodology`, lastModified, changeFrequency: 'yearly', priority: 0.7 },
    { url: `${base}/site-map`, lastModified, changeFrequency: 'monthly', priority: 0.35 },
    { url: `${base}/cookies`, lastModified, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${base}/privacy`, lastModified, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${base}/terms`, lastModified, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${base}/refund-policy`, lastModified, changeFrequency: 'yearly', priority: 0.2 },
  ];

  const toolRoutes: MetadataRoute.Sitemap = ALL_TOOLS.map((tool) => ({
    url: `${base}${tool.href}`,
    lastModified,
    changeFrequency: 'monthly' as const,
    priority: tool.featured ? 0.8 : 0.7,
  }));

  const subRoutes: MetadataRoute.Sitemap = TOOL_SUB_PAGES.map((path) => ({
    url: `${base}${path}`,
    lastModified,
    changeFrequency: 'monthly' as const,
    priority: 0.6,
  }));

  const categoryRoutes: MetadataRoute.Sitemap = TOOL_CATEGORY_PAGES.map((page) => ({
    url: `${base}/free-tools/${page.slug}`,
    lastModified,
    changeFrequency: 'monthly' as const,
    priority: 0.75,
  }));

  const compareRoutes: MetadataRoute.Sitemap = COMPARISON_SLUGS.map((slug) => ({
    url: `${base}/compare/${slug}`,
    lastModified,
    changeFrequency: 'monthly' as const,
    priority: 0.6,
  }));

  const guideRoutes: MetadataRoute.Sitemap = [
    '/guides/seo-page-audit-guide',
    '/guides/generative-engine-optimization-guide',
    '/guides/how-to-get-cited-in-ai-search',
    '/guides/keyword-gap-analysis-guide',
    '/guides/technical-seo-launch-checklist',
    '/guides/best-geo-tools',
    '/guides/affiliate-marketing-tools-for-publishers',
  ].map((path) => ({
    url: `${base}${path}`,
    lastModified,
    changeFrequency: 'monthly' as const,
    priority: 0.78,
  }));

  return [...staticRoutes, ...categoryRoutes, ...toolRoutes, ...subRoutes, ...compareRoutes, ...guideRoutes];
}
