import Link from 'next/link';
import type { ToolCategory, ToolDefinition } from '@/lib/free-tools/types';
import { absoluteUrl } from '@/lib/site';

export interface ToolCategoryPageConfig {
  slug: string;
  title: string;
  description: string;
  intro: string;
  keywords: string[];
  categories: ToolCategory[];
  eyebrow: string;
  howTo: string[];
  highlights: string[];
}

export const TOOL_CATEGORY_PAGES: ToolCategoryPageConfig[] = [
  {
    slug: 'seo-tools',
    title: 'Free SEO Tools',
    description: 'Free SEO tools for on-page optimization, keyword opportunities, technical checks, content analysis, and search visibility',
    intro: 'Use BlogPilot’s free SEO toolkit to audit pages, improve metadata, discover keyword gaps, evaluate content structure, and find technical issues that can hold organic growth back',
    keywords: ['free SEO tools', 'SEO tools', 'on-page SEO tools', 'SEO audit tools'],
    categories: ['seo', 'technical-seo', 'structured-data', 'keywords', 'content', 'internal-linking'],
    eyebrow: 'SEO Toolkit',
    howTo: ['Start with a page audit to identify the highest-impact on-page issues.', 'Use keyword and opportunity tools to find topics worth targeting.', 'Apply the fixes and re-check the page before publishing or refreshing content.'],
    highlights: ['On-page audits', 'Keyword opportunities', 'SERP research', 'Actionable technical checks'],
  },
  {
    slug: 'geo-tools',
    title: 'Free GEO & AI Search Tools',
    description: 'Free GEO tools for AI-search readiness, crawler access, entity clarity, citations, answer structure, and machine-readable content',
    intro: 'Prepare content for the shift from traditional search results to answer engines and AI-powered discovery with transparent, deterministic GEO diagnostics',
    keywords: ['free GEO tools', 'AI search optimization tools', 'generative engine optimization', 'AI citation checker'],
    categories: ['geo'],
    eyebrow: 'GEO / AI Search',
    howTo: ['Run a GEO audit to establish a baseline for crawlability and extractability.', 'Check citations, entities, answer structure, and schema for missing signals.', 'Compare pages and prioritize the observable improvements that strengthen clarity and evidence.'],
    highlights: ['AI-search audits', 'Citation readiness', 'Entity consistency', 'Answer optimization'],
  },
  {
    slug: 'technical-seo-tools',
    title: 'Free Technical SEO Tools',
    description: 'Free technical SEO tools for speed, indexability, redirects, HTTP headers, images, sitemaps, robots.txt, and crawl health',
    intro: 'Find technical issues that can interfere with crawling, indexing, rendering, or page experience before they become persistent organic-search problems',
    keywords: ['free technical SEO tools', 'technical SEO checker', 'website SEO audit', 'crawlability tools'],
    categories: ['technical-seo', 'structured-data'],
    eyebrow: 'Technical SEO',
    howTo: ['Check technical access and indexability first.', 'Inspect speed, redirects, headers, images, and sitemaps for bottlenecks.', 'Fix the highest-impact issues, then validate the affected URLs again.'],
    highlights: ['Indexability checks', 'Performance signals', 'Structured data', 'Crawl diagnostics'],
  },
  {
    slug: 'keyword-research-tools',
    title: 'Free Keyword Research Tools',
    description: 'Free keyword research and gap-analysis tools for finding search opportunities, measuring keyword usage, and building stronger content plans',
    intro: 'Turn search demand into focused content decisions by identifying keyword gaps, analyzing density, and connecting queries to realistic content opportunities',
    keywords: ['free keyword research tools', 'keyword gap analyzer', 'keyword SEO tools', 'keyword opportunity tools'],
    categories: ['keywords', 'seo'],
    eyebrow: 'Keyword Research',
    howTo: ['Start with the query or keyword you want to understand.', 'Compare opportunities against existing content and competing pages.', 'Build content around search intent instead of forcing keywords into existing copy.'],
    highlights: ['Keyword gaps', 'Search intent', 'Opportunity analysis', 'Content targeting'],
  },
  {
    slug: 'ai-seo-tools',
    title: 'Free AI SEO Tools',
    description: 'Free AI and AI-search tools for content analysis, rewriting, summarization, entity understanding, answer structure, and GEO readiness',
    intro: 'Use AI where it improves research and content workflows while keeping the underlying SEO decisions transparent and reviewable',
    keywords: ['free AI SEO tools', 'AI SEO tools', 'AI content tools for SEO', 'AI search tools'],
    categories: ['ai', 'geo'],
    eyebrow: 'AI + SEO',
    howTo: ['Use AI analysis to understand content, tone, entities, or answer structure.', 'Combine AI-assisted insights with SEO and evidence signals rather than relying on generated text alone.', 'Review the output for accuracy, originality, and usefulness before publishing.'],
    highlights: ['AI content analysis', 'Entity understanding', 'Answer structure', 'AI-search readiness'],
  },
  {
    slug: 'content-seo-tools',
    title: 'Free Content SEO Tools',
    description: 'Free content and on-page tools for readability, headings, word counts, internal links, snippets, and article structure',
    intro: 'Improve the usefulness and structure of content with focused tools for readability, headings, links, snippets, and publishing-ready SEO details',
    keywords: ['free content SEO tools', 'content optimization tools', 'SEO writing tools', 'article optimization'],
    categories: ['content', 'text', 'internal-linking'],
    eyebrow: 'Content SEO',
    howTo: ['Analyze the structure and readability of the draft.', 'Strengthen internal links, headings, metadata, and search snippets.', 'Review the finished article as a reader first, then validate the SEO signals.'],
    highlights: ['Content structure', 'Readability', 'Internal linking', 'Snippet optimization'],
  },
];

export function getToolCategoryPage(slug: string) {
  return TOOL_CATEGORY_PAGES.find((item) => item.slug === slug);
}

function filterTools(config: ToolCategoryPageConfig, tools: ToolDefinition[]) {
  const unique = new Map<string, ToolDefinition>();
  for (const tool of tools) {
    if (config.categories.includes(tool.category)) unique.set(tool.slug, tool);
  }
  return Array.from(unique.values());
}

export function ToolCategoryPage({
  config,
  tools,
}: {
  config: ToolCategoryPageConfig;
  tools: ToolDefinition[];
}) {
  const visibleTools = filterTools(config, tools);
  const itemList = visibleTools.map((tool, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name: tool.title,
    url: absoluteUrl(tool.href),
  }));

  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: config.title,
        description: config.description,
        url: absoluteUrl('/free-tools/' + config.slug),
        isPartOf: { '@id': absoluteUrl('/free-tools') + '#collection' },
      },
      {
        '@type': 'ItemList',
        name: config.title,
        numberOfItems: visibleTools.length,
        itemListElement: itemList,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'BlogPilot AI', item: absoluteUrl('/') },
          { '@type': 'ListItem', position: 2, name: 'Free Tools', item: absoluteUrl('/free-tools') },
          { '@type': 'ListItem', position: 3, name: config.title, item: absoluteUrl('/free-tools/' + config.slug) },
        ],
      },
    ],
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 md:py-14">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />

      <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
        <Link href="/free-tools" className="hover:text-foreground">Free tools</Link>
        <span className="mx-2" aria-hidden>/</span>
        <span>{config.title}</span>
      </nav>

      <header className="mt-8 max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">{config.eyebrow}</p>
        <h1 className="mt-3 text-4xl font-extrabold tracking-tight text-balance sm:text-5xl">{config.title}</h1>
        <p className="mt-5 text-lg leading-relaxed text-muted-foreground">{config.intro}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          {config.keywords.map((keyword) => (
            <span key={keyword} className="rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground">{keyword}</span>
          ))}
        </div>
      </header>

      <section className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {config.highlights.map((highlight) => (
          <div key={highlight} className="rounded-2xl border border-border bg-card/60 p-5">
            <p className="text-sm font-semibold">{highlight}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Focused diagnostics and practical recommendations for real publishing workflows</p>
          </div>
        ))}
      </section>

      <section className="mt-12">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Explore the tools</h2>
            <p className="mt-2 text-sm text-muted-foreground">{visibleTools.length} tools in this topic cluster.</p>
          </div>
          <Link href="/free-tools" className="text-sm font-semibold text-primary hover:underline">View all tools</Link>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleTools.map((tool) => (
            <Link key={tool.slug} href={tool.href} className="group rounded-2xl border border-border bg-card/60 p-5 transition hover:-translate-y-0.5 hover:border-foreground/20 hover:bg-card">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-semibold tracking-tight">{tool.title}</h3>
                {tool.isNew && <span className="rounded-full bg-brand/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-brand">New</span>}
              </div>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{tool.description}</p>
              <span className="mt-4 inline-flex text-sm font-semibold text-primary group-hover:underline">{tool.cta} →</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-14 grid gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border border-border bg-card/60 p-7">
          <h2 className="text-xl font-bold">How to use this toolkit</h2>
          <ol className="mt-5 space-y-4">
            {config.howTo.map((step, index) => (
              <li key={step} className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-foreground text-xs font-bold text-background">{index + 1}</span>
                <p className="pt-1 text-sm leading-relaxed text-muted-foreground">{step}</p>
              </li>
            ))}
          </ol>
        </div>

        <div className="rounded-3xl border border-border bg-card/60 p-7">
          <h2 className="text-xl font-bold">Why BlogPilot keeps the tools free</h2>
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            These tools are designed to answer practical research and optimization questions before you commit to a larger workflow. Basic use is public and does not require an account, while the paid platform adds connected-site workflows, automation, publishing, and ongoing monitoring
          </p>
          <Link href="/signup" className="mt-5 inline-flex rounded-xl bg-foreground px-5 py-2.5 text-sm font-semibold text-background hover:opacity-90">
            Start free
          </Link>
        </div>
      </section>
    </main>
  );
}
