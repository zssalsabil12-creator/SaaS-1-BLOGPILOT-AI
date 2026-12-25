import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ALL_TOOLS } from '@/lib/free-tools/tool-registry';
import { absoluteUrl } from '@/lib/site';
import { TOOL_CATEGORY_PAGES, ToolCategoryPage, getToolCategoryPage } from '@/components/free-tools/free-tool-category-page';

export const dynamicParams = false;

export function generateStaticParams() {
  return TOOL_CATEGORY_PAGES.map((page) => ({ category: page.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string }>;
}): Promise<Metadata> {
  const { category } = await params;
  const config = getToolCategoryPage(category);
  if (!config) return {};
  return {
    title: config.seoTitle ?? config.title,
    description: config.description,
    keywords: config.keywords,
    alternates: { canonical: absoluteUrl('/free-tools/' + config.slug) },
    openGraph: {
      title: config.title + ' — BlogPilot AI',
      description: config.description,
      url: absoluteUrl('/free-tools/' + config.slug),
      type: 'website',
      siteName: 'BlogPilot AI',
    },
    twitter: {
      card: 'summary_large_image',
      title: config.title + ' — BlogPilot AI',
      description: config.description,
    },
  };
}

export default async function FreeToolCategoryRoute({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const { category } = await params;
  const config = getToolCategoryPage(category);
  if (!config) notFound();

  return <ToolCategoryPage config={config} tools={ALL_TOOLS} />;
}
