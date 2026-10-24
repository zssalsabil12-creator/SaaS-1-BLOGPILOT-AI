import { absoluteUrl } from '@/lib/site';

export type Guide = {
  slug: string;
  title: string;
  description: string;
  eyebrow: string;
  updated: string;
  readingTime: string;
  intro: string;
  sections: Array<{ heading: string; paragraphs: string[]; bullets?: string[] }>;
  tools: Array<{ label: string; href: string }>;
  sources: Array<{ label: string; href: string }>;
};

export const GUIDES: Guide[] = [
  {
    slug: 'seo-page-audit-guide',
    title: 'How to Run an SEO Page Audit That Leads to Real Fixes',
    description: 'A practical SEO page-audit framework covering crawlability, titles, headings, content, links, structured data, and validation after the fix',
    eyebrow: 'Technical SEO',
    updated: '2026-10-06',
    readingTime: '8 min read',
    intro: 'A useful SEO audit is not a checklist of warnings. It should explain what is observable, why the issue matters, which fixes have the highest leverage, and how to verify the result after implementation',
    sections: [
      {
        heading: 'Start with access and indexability',
        paragraphs: [
          'Before reviewing copy, make sure the page can be fetched and is eligible for indexing. Check the HTTP response, HTTPS, canonical URL, robots directives, sitemap coverage, and whether the page depends on interactions or hidden states to expose important content.',
          'A technically beautiful page that search engines cannot reliably access is not an optimization success. Keep the canonical URL stable and make sure important pages are discoverable through normal internal links.',
        ],
        bullets: ['HTTP status and redirect chain', 'Canonical and indexability signals', 'Robots.txt and sitemap coverage', 'Important content available in HTML text'],
      },
      {
        heading: 'Audit the page as a searcher',
        paragraphs: [
          'The title, main heading, opening section, and page structure should make the topic obvious. Avoid forcing a keyword into every paragraph. Instead, satisfy the intent that brought the visitor to the page and make the next useful action obvious.',
          'Google currently emphasizes helpful, reliable, people-first content and warns against producing large amounts of thin or search-engine-first material. (See the Google source linked below.)',
        ],
        bullets: ['Descriptive title and H1', 'Clear answer to the primary intent', 'Useful supporting detail', 'Original analysis rather than paraphrased filler'],
      },
      {
        heading: 'Check the information architecture',
        paragraphs: [
          'Internal links are part of the discovery system. Link from strong hub pages to important tools and guides, and from each guide back to the relevant product or free tool. Use concise anchor text that describes the destination.',
          'A strong page should fit into a recognizable topic cluster. This gives both people and crawlers a clear path from broad education to focused utilities.',
        ],
      },
      {
        heading: 'Validate structured data against visible content',
        paragraphs: [
          'Use structured data to clarify what the page already says; do not use markup to claim facts that are not visible. Google explicitly recommends that structured data match visible page content.',
        ],
        bullets: ['BreadcrumbList for navigational context', 'Article/WebPage where appropriate', 'SoftwareApplication for genuine public tools', 'FAQ markup only where the FAQ is actually visible and useful'],
      },
      {
        heading: 'Finish with measurement',
        paragraphs: [
          'An audit is only useful when it changes something. After fixing the page, re-run the relevant checks and record the before/after condition. Then use Search Console to understand impressions, clicks, queries, and landing-page performance over time.',
          'For AI search, treat citation activity as an observed outcome rather than a guaranteed ranking metric. Bing now exposes cited pages and grounding queries as observational signals.',
        ],
      },
    ],
    tools: [
      { label: 'SEO Page Audit', href: '/free-tools/seo-page-audit' },
      { label: 'Index Status Checker', href: '/free-tools/index-status-checker' },
      { label: 'Internal Link Finder', href: '/free-tools/internal-link-finder' },
      { label: 'Schema Validator', href: '/free-tools/schema-validator' },
    ],
    sources: [
      { label: 'Google: Helpful, reliable, people-first content', href: 'https://developers.google.com/search/docs/fundamentals/creating-helpful-content' },
      { label: 'Google: AI features and your website', href: 'https://developers.google.com/search/docs/appearance/ai-features' },
      { label: 'Google: Search appearance and structured data', href: 'https://developers.google.com/search/docs/appearance/' },
    ],
  },
  {
    slug: 'generative-engine-optimization-guide',
    title: 'Generative Engine Optimization (GEO): A Practical Framework for AI Search',
    description: 'A practical GEO framework for making content easier for AI-powered search systems to retrieve, understand, verify, and cite',
    eyebrow: 'GEO / AI Search',
    updated: '2026-10-06',
    readingTime: '9 min read',
    intro: 'GEO should not be treated as a secret prompt or a special AI-only markup layer. The durable approach is to make a page clear, crawlable, evidence-backed, internally connected, and genuinely useful',
    sections: [
      {
        heading: 'Understand what AI search needs',
        paragraphs: [
          'Modern answer systems retrieve information from web documents and combine evidence across related searches. Google says its AI features still rely on the same foundational SEO requirements and notes that there are no special AI-only technical requirements or files needed for AI Overviews and AI Mode.',
          'The durable GEO foundation is strong web publishing: accessible pages, clear text, useful structure, trustworthy claims, and strong internal discovery.',
        ],
      },
      {
        heading: 'Write answer-first sections',
        paragraphs: [
          'Important questions should receive direct answers close to the heading that asks them. Then add the context, evidence, examples, caveats, and supporting details a reader would need to make a decision.',
          'This is especially useful for comparison, how-to, definition, and troubleshooting content where an AI system can extract a self-contained answer and still link readers to the deeper page.',
        ],
        bullets: ['Use descriptive H2/H3 questions', 'Answer the question before expanding it', 'Keep important facts in normal HTML text', 'Use tables and lists where comparison benefits from structure'],
      },
      {
        heading: 'Make claims verifiable',
        paragraphs: [
          'Citation readiness is stronger when claims can be checked. Link to primary sources when discussing standards, product behavior, official documentation, pricing, or public research. Separate measured data from interpretation and label opinions as opinions.',
          'Bing now exposes cited URLs and grounding queries through AI Performance reporting, giving publishers an observational way to understand real citation activity.',
        ],
      },
      {
        heading: 'Build entity clarity across the site',
        paragraphs: [
          'Use the same product name, organization name, URLs, and factual descriptions across your header, About page, footer, Organization structured data, product pages, and guides. Avoid inventing credentials or authorship.',
        ],
      },
      {
        heading: 'Measure AI visibility instead of guessing',
        paragraphs: [
          'Google includes traffic from AI features inside the normal Search Console web reporting, while Bing provides AI Performance views for citations and grounding queries. Use those systems when available instead of treating a synthetic GEO score as proof of actual visibility.',
        ],
      },
    ],
    tools: [
      { label: 'GEO Audit', href: '/free-tools/geo-audit' },
      { label: 'AI Citation Readiness', href: '/free-tools/ai-citation-readiness' },
      { label: 'AI Entity Graph', href: '/free-tools/ai-entity-graph' },
      { label: 'GEO Compare', href: '/free-tools/geo-compare' },
    ],
    sources: [
      { label: 'Google: AI features and your website', href: 'https://developers.google.com/search/docs/appearance/ai-features' },
      { label: 'Bing: AI Performance in Webmaster Tools', href: 'https://blogs.bing.com/webmaster/2026/2/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview/' },
      { label: 'OpenAI: Publishers and Developers FAQ', href: 'https://help.openai.com/en/articles/12627856-publishers-and-developers-faq' },
    ],
  },
  {
    slug: 'how-to-get-cited-in-ai-search',
    title: 'How to Increase the Chance of Being Cited in AI Search',
    description: 'A practical content and technical framework for increasing the likelihood that AI search systems can discover, understand, and reference your pages',
    eyebrow: 'AI Visibility',
    updated: '2026-10-06',
    readingTime: '8 min read',
    intro: 'No site can guarantee an AI citation. What you can do is remove avoidable barriers and publish stronger evidence so retrieval systems have a clear reason to use your page',
    sections: [
      {
        heading: '1. Make the page crawlable',
        paragraphs: [
          'AI search cannot reliably cite content it cannot access. Keep the public page available to search crawlers, make sure your CDN or firewall does not block legitimate bots, and use a sitemap to expose your canonical URLs.',
          'OpenAI specifically advises publishers to avoid blocking OAI-SearchBot if they want their content to be discoverable and cited in ChatGPT Search.',
        ],
      },
      {
        heading: '2. Put the answer in text',
        paragraphs: [
          'Important facts should not exist only inside screenshots, canvas elements, charts, or client-only interactions. Keep the core explanation in normal HTML text with descriptive headings and enough surrounding context to stand on its own.',
        ],
      },
      {
        heading: '3. Add evidence and provenance',
        paragraphs: [
          'When a claim depends on an external source, link it. Prefer primary documentation and original research over a chain of sites repeating the same statement. When using numbers, include units, dates, scope, and the source behind them.',
        ],
      },
      {
        heading: '4. Create focused topic clusters',
        paragraphs: [
          'A single guide rarely establishes strong topical coverage. Connect related guides, tools, product pages, methodology pages, and comparison pages with logical internal links. Google explicitly calls out internal linking as a continuing best practice for AI features.',
        ],
      },
      {
        heading: '5. Keep facts current',
        paragraphs: [
          'AI answers are sensitive to freshness and retrieval quality. When a tool, pricing plan, specification, or external service changes, update the relevant page and its structured data together. For Bing-powered experiences, IndexNow can help communicate content changes to participating engines.',
        ],
      },
      {
        heading: '6. Measure real citations',
        paragraphs: [
          'Do not treat a local GEO score as proof that an AI system will cite you. Watch Search Console and, where available, Bing AI Performance for actual cited pages and grounding queries. Those observed signals are far more valuable than a synthetic ranking number.',
        ],
      },
    ],
    tools: [
      { label: 'AI Citation Readiness', href: '/free-tools/ai-citation-readiness' },
      { label: 'Citation Source Checker', href: '/free-tools/citation-source-checker' },
      { label: 'GEO Audit', href: '/free-tools/geo-audit' },
      { label: 'Entity Consistency', href: '/free-tools/entity-consistency' },
    ],
    sources: [
      { label: 'OpenAI: Publishers and Developers FAQ', href: 'https://help.openai.com/en/articles/12627856-publishers-and-developers-faq' },
      { label: 'Google: AI features and your website', href: 'https://developers.google.com/search/docs/appearance/ai-features' },
      { label: 'Bing: AI Performance in Webmaster Tools', href: 'https://blogs.bing.com/webmaster/2026/2/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview/' },
    ],
  },
  {
    slug: 'keyword-gap-analysis-guide',
    title: 'Keyword Gap Analysis: From Competitor Pages to Better Content Opportunities',
    description: 'How to use keyword and competitor gaps to prioritize content opportunities without producing thin, search-engine-first pages',
    eyebrow: 'Content Strategy',
    updated: '2026-10-06',
    readingTime: '7 min read',
    intro: 'Keyword gap analysis is most valuable when it helps you decide what deserves a useful page. The goal is not to publish every missing query; it is to identify underserved intent and create something worth choosing',
    sections: [
      {
        heading: 'Start with audience and intent',
        paragraphs: [
          'Define the audience and the job the page should help them complete. Then group keywords by intent rather than treating each query as a separate article. This reduces duplication and keeps the information architecture understandable.',
        ],
      },
      {
        heading: 'Separate genuine gaps from variants',
        paragraphs: [
          'Different phrases can describe the same task. Consolidate close variants when one page can satisfy them well, and create separate pages only when the intent, audience, or decision context is materially different.',
        ],
      },
      {
        heading: 'Score opportunities with evidence',
        paragraphs: [
          'Useful prioritization combines search demand, business relevance, current coverage, competitor quality, conversion potential, and the effort required to create something better. Do not treat raw search volume as a promise of traffic.',
        ],
        bullets: ['Demand and query intent', 'Existing page quality', 'Competitor coverage', 'Business relevance', 'Effort versus expected value'],
      },
      {
        heading: 'Create a page that adds something new',
        paragraphs: [
          'Google currently emphasizes original, helpful, comprehensive information and cautions against mass-producing pages primarily to attract search visits. Build the page you would want even if search engines did not exist.',
        ],
      },
      {
        heading: 'Connect the cluster',
        paragraphs: [
          'Use one strong hub page to connect the topic cluster, then link to focused pages and supporting tools. This makes the relationship between broad education, practical analysis, and product workflows explicit.',
        ],
      },
    ],
    tools: [
      { label: 'Keyword Gap Analyzer', href: '/free-tools/keyword-gap-analyzer' },
      { label: 'Content Opportunity Analyzer', href: '/free-tools/content-opportunity-analyzer' },
      { label: 'Keyword Density', href: '/free-tools/keyword-density' },
    ],
    sources: [
      { label: 'Google: Helpful, reliable, people-first content', href: 'https://developers.google.com/search/docs/fundamentals/creating-helpful-content' },
    ],
  },
  {
    slug: 'technical-seo-launch-checklist',
    title: 'Technical SEO Launch Checklist for a New Website',
    description: 'A launch-ready technical SEO checklist covering crawlability, canonical URLs, robots, sitemaps, metadata, structured data, performance, and monitoring',
    eyebrow: 'Launch Readiness',
    updated: '2026-10-06',
    readingTime: '9 min read',
    intro: 'Technical SEO at launch is mostly about removing ambiguity. Search engines should be able to discover the right URLs, fetch them, understand their purpose, and distinguish public pages from private application routes',
    sections: [
      {
        heading: 'Crawl the public surface',
        paragraphs: [
          'Verify that public pages return successful responses, private routes require authentication, and important content is not accidentally hidden behind login or robots directives. Keep the canonical URL stable.',
        ],
      },
      {
        heading: 'Publish robots.txt and a sitemap',
        paragraphs: [
          'Use robots.txt to express crawl permissions and a sitemap to help search engines discover canonical public URLs. Google recommends sitemaps as part of the discovery workflow, especially when launching or maintaining larger sites.',
        ],
      },
      {
        heading: 'Verify metadata and structured data',
        paragraphs: [
          'Every indexable page should have a unique title, useful description, canonical URL, and appropriate Open Graph metadata. Structured data should describe content that is visibly present rather than making unsupported claims.',
        ],
      },
      {
        heading: 'Protect the private application',
        paragraphs: [
          'Admin, dashboard, API, login, and signup surfaces should not compete with marketing pages for indexation. Keep them inaccessible to crawlers where appropriate and keep public resources fast and static whenever practical.',
        ],
      },
      {
        heading: 'Measure after launch',
        paragraphs: [
          'Verify the site in Search Console, submit the sitemap, inspect representative URLs, and monitor indexing and performance. Google’s AI features also use the same underlying eligibility and web search signals, so Search Console remains foundational.',
        ],
      },
    ],
    tools: [
      { label: 'SEO Page Audit', href: '/free-tools/seo-page-audit' },
      { label: 'HTTP Header Checker', href: '/free-tools/http-header-checker' },
      { label: 'Sitemap Analyzer', href: '/free-tools/sitemap-analyzer' },
      { label: 'Robots.txt Generator', href: '/free-tools/robots-txt-generator' },
    ],
    sources: [
      { label: 'Google: AI features and your website', href: 'https://developers.google.com/search/docs/appearance/ai-features' },
      { label: 'Google: Article structured data and sitemap guidance', href: 'https://developers.google.com/search/docs/appearance/structured-data/article' },
      { label: 'OpenAI: Publishers and Developers FAQ', href: 'https://help.openai.com/en/articles/12627856-publishers-and-developers-faq' },
    ],
  },
];

export function getGuide(slug: string) {
  return GUIDES.find((guide) => guide.slug === slug);
}

export function guideUrl(slug: string) {
  return absoluteUrl('/guides/' + slug);
}
