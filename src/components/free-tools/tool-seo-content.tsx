import Link from 'next/link';
import { ALL_TOOLS } from '@/lib/free-tools/tool-registry';
import type { ToolCategory } from '@/lib/free-tools/types';

const CATEGORY_HUBS: Partial<Record<ToolCategory, { slug: string; label: string; focus: string }>> = {
  seo: { slug: 'seo-tools', label: 'Free SEO Tools', focus: 'on-page SEO, keyword opportunities, and search visibility' },
  geo: { slug: 'geo-tools', label: 'GEO & AI Search Tools', focus: 'AI-search readiness, citations, entities, and answer structure' },
  'technical-seo': { slug: 'technical-seo-tools', label: 'Technical SEO Tools', focus: 'crawlability, indexability, speed, redirects, and technical health' },
  keywords: { slug: 'keyword-research-tools', label: 'Keyword Research Tools', focus: 'keyword gaps, demand signals, and content targeting' },
  content: { slug: 'content-seo-tools', label: 'Content SEO Tools', focus: 'content structure, readability, and publishing quality' },
  text: { slug: 'content-seo-tools', label: 'Content SEO Tools', focus: 'content structure, readability, and publishing quality' },
  'internal-linking': { slug: 'content-seo-tools', label: 'Content SEO Tools', focus: 'internal links and topical relationships' },
  'structured-data': { slug: 'technical-seo-tools', label: 'Technical SEO Tools', focus: 'structured data and technical search signals' },
  ai: { slug: 'ai-seo-tools', label: 'AI SEO Tools', focus: 'AI-assisted content analysis and AI-search workflows' },
};

const CATEGORY_GUIDANCE: Record<string, { why: string; checks: string[] }> = {
  seo: {
    why: 'It helps identify practical on-page and search-visibility issues before you publish or refresh a page.',
    checks: ['Search intent alignment', 'Titles, descriptions, and headings', 'Content and internal-link opportunities'],
  },
  geo: {
    why: 'It focuses on observable signals that make a page easier for retrieval and answer systems to understand, verify, and quote.',
    checks: ['Direct answer structure', 'Entity and source clarity', 'Crawler, schema, and citation signals'],
  },
  'technical-seo': {
    why: 'Technical problems can prevent search engines from fetching, rendering, indexing, or efficiently processing a page.',
    checks: ['HTTP and redirect behavior', 'Indexability and crawl signals', 'Performance and structured-data health'],
  },
  keywords: {
    why: 'Keyword research is strongest when it connects search demand to realistic content opportunities and intent.',
    checks: ['Query relevance', 'Competitor and gap signals', 'Natural keyword usage'],
  },
  content: {
    why: 'Readable, well-structured content is easier for both people and machine systems to understand.',
    checks: ['Heading hierarchy', 'Readability and depth', 'Clear next steps for the reader'],
  },
  text: {
    why: 'Text-level checks help you understand the structure and quality of the material before it becomes a published page.',
    checks: ['Length and sentence structure', 'Keyword frequency', 'Clarity and consistency'],
  },
  'internal-linking': {
    why: 'Useful internal links connect related pages, distribute context, and help readers and crawlers discover deeper content.',
    checks: ['Relevant target pages', 'Descriptive anchor text', 'Topical relationships'],
  },
  'structured-data': {
    why: 'Structured data makes important page entities explicit and gives machine-readable systems a clearer representation of the content.',
    checks: ['Valid JSON-LD', 'Required and recommended properties', 'Consistent entity details'],
  },
  ai: {
    why: 'AI-assisted SEO is most useful when it supports research and editing rather than replacing editorial judgment.',
    checks: ['Content understanding', 'Tone and entity signals', 'Human review before publishing'],
  },
};

function normalizeCategory(category: ToolCategory): string {
  return CATEGORY_GUIDANCE[category] ? category : 'seo';
}

export function ToolSeoContent({ slug }: { slug: string }) {
  const tool = ALL_TOOLS.find((item) => item.slug === slug);
  if (!tool) return null;

  const category = normalizeCategory(tool.category);
  const guidance = CATEGORY_GUIDANCE[category];
  const hub = CATEGORY_HUBS[tool.category] ?? CATEGORY_HUBS.seo;
  const related = ALL_TOOLS
    .filter((item) => item.category === tool.category && item.slug !== tool.slug)
    .slice(0, 3);

  return (
    <section className="mx-auto mt-12 max-w-4xl space-y-6" aria-label="Tool guide">
      <header data-reveal>
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.17em] text-brand">SEO guide</p>
        <h2 className="font-story mt-2 text-3xl font-medium tracking-[-0.035em] text-[#111614] sm:text-4xl">
          How to use {tool.title}
        </h2>
        <p className="mt-3 max-w-2xl text-[15px] leading-7 text-muted-foreground">{tool.description} {guidance.why}</p>
      </header>

      <div className="grid gap-5 md:grid-cols-2">
        <article data-reveal style={{ '--reveal-delay': '60ms' } as React.CSSProperties} className="site-card p-6">
          <h3 className="text-base font-bold text-[#111614]">What this tool helps you check</h3>
          <ul className="mt-4 space-y-3 text-sm leading-6 text-muted-foreground">
            {guidance.checks.map((item) => (
              <li key={item} className="flex gap-3">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" aria-hidden />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </article>

        <article data-reveal style={{ '--reveal-delay': '120ms' } as React.CSSProperties} className="site-card p-6">
          <h3 className="text-base font-bold text-[#111614]">A practical workflow</h3>
          <ol className="mt-4 space-y-3 text-sm leading-6 text-muted-foreground">
            <li><strong className="text-foreground">1. Run the check</strong> Start with the page, text, keyword, or data the tool expects</li>
            <li><strong className="text-foreground">2. Read the evidence</strong> Separate observed signals from assumptions and prioritize the issues that are actually measurable</li>
            <li><strong className="text-foreground">3. Apply the fix</strong> Update the source content or technical implementation, then validate the result again</li>
          </ol>
        </article>
      </div>

      {hub && (
        <nav data-reveal className="site-card p-6" aria-label="Related SEO topic">
          <h3 className="text-base font-bold text-[#111614]">Explore more {hub.label.toLowerCase()}</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            Continue with tools focused on {hub.focus}.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href={`/free-tools/${hub.slug}`} className="inline-flex items-center gap-2 rounded-full bg-[#111614] px-5 py-2.5 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-[#1D4B37]">
              Browse the topic hub
            </Link>
            <Link href="/free-tools" className="inline-flex items-center gap-2 rounded-full border border-[#E2E3DE] bg-white px-5 py-2.5 text-sm font-semibold text-[#111614] transition hover:-translate-y-0.5 hover:bg-[#F7F7F4]">
              View all free tools
            </Link>
          </div>
        </nav>
      )}

      {related.length > 0 && (
        <div data-reveal>
          <h3 className="text-base font-bold text-[#111614]">Related {tool.category.replace('-', ' ')} tools</h3>
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            {related.map((item) => (
              <Link key={item.slug} href={item.href} data-tilt className="rounded-2xl border border-border bg-card/60 p-4 transition hover:border-[#1D4B37]/35 hover:bg-card">
                <span className="text-sm font-semibold">{item.title}</span>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">{item.description}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
