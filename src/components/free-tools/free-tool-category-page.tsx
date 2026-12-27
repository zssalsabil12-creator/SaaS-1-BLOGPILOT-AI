import Link from 'next/link';
import type { ToolCategory, ToolDefinition } from '@/lib/free-tools/types';
import { absoluteUrl } from '@/lib/site';

export interface ToolCategoryPageConfig {
  slug: string;
  title: string;
  seoTitle?: string;
  description: string;
  intro: string;
  keywords: string[];
  categories: ToolCategory[];
  eyebrow: string;
  howTo: string[];
  highlights: string[];
  sections?: Array<{ heading: string; paragraphs: string[]; bullets?: string[] }>;
  faqs?: Array<{ question: string; answer: string }>;
}

export const TOOL_CATEGORY_PAGES: ToolCategoryPageConfig[] = [
  {
    slug: 'seo-tools',
    title: 'Free SEO Tools for Website Audits, Keywords & Optimization',
    seoTitle: 'Free SEO Tools for Website Audits & Keywords',
    description: 'Use free website SEO tools to audit pages, research keywords, find competitor gaps, check technical issues, and improve on-page content and internal links.',
    intro: 'Start with a free website SEO audit, then research keywords, compare competitor gaps, check technical SEO, and strengthen internal links before publishing or refreshing a page.',
    keywords: ['free SEO tools', 'best free SEO tools', 'website SEO audit tool', 'keyword gap analysis tool', 'SEO tools for affiliate websites'],
    categories: ['seo', 'technical-seo', 'structured-data', 'keywords', 'content', 'internal-linking'],
    eyebrow: 'SEO Toolkit',
    howTo: ['Start with a page audit to identify the highest-impact on-page issues.', 'Use keyword and opportunity tools to find topics worth targeting.', 'Apply the fixes and re-check the page before publishing or refreshing content.'],
    highlights: ['On-page SEO audits', 'Keyword gap analysis', 'Technical SEO checks', 'Content optimization'],
    sections: [
      {
        heading: 'Start with a website SEO audit',
        paragraphs: [
          'A useful SEO audit starts with the page a visitor or search engine actually sees. Review the title tag, meta description, heading structure, image alternatives, internal links, and structured data before making broad content changes.',
          'Use the SEO Page Audit for a page-level review, then open the focused tools below when you need to inspect one issue in more detail.'
        ],
        bullets: ['Check titles and meta descriptions', 'Review headings and page structure', 'Inspect images, links, and structured data']
      },
      {
        heading: 'Find search opportunities before writing',
        paragraphs: [
          'A keyword gap is useful only when it reveals a topic your audience needs and your site can serve well. Compare competitor coverage, group close variants by intent, and choose a page format that answers the searcher’s task instead of repeating the same phrase across several pages.'
        ]
      },
      {
        heading: 'Use the right tool for each SEO task',
        paragraphs: [
          'For on-page checks, start with an SEO audit. For competitor gaps, use the Keyword Gap Analyzer. For crawling and indexability, move to the technical SEO tools. For readability, headings, and internal links, use the content SEO tools. This keeps the workflow focused and avoids treating one score as a complete measure of SEO performance.'
        ]
      }
    ],
    faqs: [
      { question: 'What are free SEO tools used for?', answer: 'Free SEO tools help you inspect pages, research keyword opportunities, check technical signals, improve metadata, and review content structure. Each tool answers a narrower question; no single score guarantees rankings.' },
      { question: 'Are these tools free to use without an account?', answer: 'Basic use of the public free-tools collection does not require an account. Account-based workflows and other platform features may have separate access requirements.' },
      { question: 'What should I check first on a new page?', answer: 'Start with search intent, title and meta description, one clear H1, useful headings, crawlability, internal links, and whether the page provides original value for the reader.' }
    ],
  },
  {
    slug: 'geo-tools',
    title: 'Free GEO Tools for AI Search Visibility & Citation Readiness',
    seoTitle: 'Free GEO Tools for AI Search Visibility',
    description: 'Explore free GEO and AEO tools for AI search visibility readiness, crawler access, entity clarity, answer structure, citation signals, and source evidence.',
    intro: 'Use free GEO and AEO tools to inspect whether a public page is accessible, clearly structured, consistent about its entities, and supported by traceable evidence. These checks measure readiness signals — not live AI citations or guaranteed rankings.',
    keywords: ['free GEO tools', 'best GEO tools', 'AI search visibility tools', 'generative engine optimization tools', 'answer engine optimization tools', 'GEO audit tool', 'llms.txt generator', 'llms.txt checker'],
    categories: ['geo'],
    eyebrow: 'GEO / AI Search',
    howTo: ['Run a GEO audit to establish a baseline for crawlability and extractability.', 'Check citations, entities, answer structure, and schema for missing signals.', 'Compare pages and prioritize the observable improvements that strengthen clarity and evidence.'],
    highlights: ['GEO page audits', 'AI crawler access', 'Citation and source checks', 'Entity and answer structure'],
    sections: [
      {
        heading: 'What do GEO tools check?',
        paragraphs: [
          'Generative engine optimization (GEO) is the practice of making useful web content easier for answer and AI-search systems to discover, understand, and verify. A practical GEO review looks at crawl access, indexability, clear entities, answer-first structure, visible source links, and machine-readable context.',
          'BlogPilot’s GEO toolkit separates these observable page signals into focused checks so you can see what a page communicates and where the evidence is incomplete.'
        ],
        bullets: ['Crawler and robots access', 'Direct answers and clear headings', 'Entity consistency and structured data', 'Source links, dates, and evidence']
      },
      {
        heading: 'GEO readiness is not the same as an AI citation',
        paragraphs: [
          'A page can be crawlable and well structured without being selected as a source in ChatGPT, Gemini, Google AI Overviews, or another answer experience. Citation decisions depend on the system, query, available sources, retrieval, and changing product behavior. A GEO score is a diagnostic summary of the signals this tool checks — it is not an official search-engine score or a prediction of citations.'
        ]
      },
      {
        heading: 'A practical GEO workflow',
        paragraphs: [
          'Start with GEO Audit to establish a page-level baseline. Use AI Crawler Checker to inspect bot access, AI Citation Readiness and Citation & Source Checker to review evidence, then check Entity Consistency and AI Content Structure. Make changes in the source page and run the checks again.'
        ]
      },
      {
        heading: 'Where llms.txt fits in AI-agent discovery',
        paragraphs: [
          'An llms.txt file is an optional proposed Markdown overview that gives compatible tools a concise description of a website and links to useful pages. It can include a site-name H1, a short summary, a Base URL, and H2 sections that group descriptive links. It does not replace robots.txt, XML sitemaps, canonical URLs, or access controls.',
          'Google states that llms.txt does not affect Google Search rankings or AI features. Consider maintaining one only as a convenience for agents or services that choose to read it. BlogPilot’s llms.txt Generator & Validator can prepare the Markdown and flag common formatting issues, but it cannot guarantee crawling, indexing, or citations.'
        ],
        bullets: ['Use robots.txt to express crawler access preferences', 'Use XML sitemaps to expose canonical URLs for search discovery', 'Use llms.txt as an optional, human-readable overview for compatible tools']
      },
      {
        heading: 'How to evaluate the best GEO tools',
        paragraphs: [
          'Compare GEO tools by the work they actually perform: technical crawl checks, entity analysis, citation-source review, AI answer monitoring, or competitor visibility tracking. Prefer clear test inputs, reproducible outputs, dated evidence, and stated limitations over an unexplained score or a promise of guaranteed AI visibility.'
        ]
      }
    ],
    faqs: [
      { question: 'Do GEO tools guarantee citations in ChatGPT or Gemini?', answer: 'No. GEO tools can inspect readiness signals such as crawlability, content structure, entities, and source evidence. No tool can guarantee that an AI system will retrieve or cite a particular page.' },
      { question: 'What is the difference between SEO and GEO?', answer: 'SEO improves how pages are discovered, understood, and presented in traditional search. GEO focuses on making content and its evidence easier for AI-powered answer experiences to retrieve and interpret. Strong technical SEO and useful content support both.' },
      { question: 'Should I allow AI crawlers in robots.txt?', answer: 'Review each crawler’s purpose and your own publishing policy before changing robots.txt. Search and user-facing retrieval crawlers are not necessarily the same as model-training crawlers; make access decisions intentionally rather than allowing every bot by default.' },
      { question: 'What should I check first for AI search readiness?', answer: 'Start with public crawl access, indexability, clear page purpose, answer-first sections, consistent entity information, visible citations, and links to primary sources.' },
      { question: 'Does llms.txt improve Google rankings?', answer: 'No. Google says llms.txt does not affect Google Search rankings or AI features. It is an optional proposed file that other tools may choose to read; it is not a substitute for robots.txt or an XML sitemap.' }
    ],
  },
  {
    slug: 'technical-seo-tools',
    title: 'Free Technical SEO Tools for Crawlability, Indexing & Site Health',
    seoTitle: 'Technical SEO Tools for Site Health',
    description: 'Use free technical SEO tools to check page speed, indexability, redirects, HTTP headers, images, XML sitemaps, robots.txt, and crawl health.',
    intro: 'Find technical issues that can interfere with crawling, indexing, rendering, or page experience before they become persistent organic-search problems',
    keywords: ['free technical SEO tools', 'technical SEO checker', 'website SEO audit', 'crawlability tools'],
    categories: ['technical-seo', 'structured-data'],
    eyebrow: 'Technical SEO',
    howTo: ['Check technical access and indexability first.', 'Inspect speed, redirects, headers, images, and sitemaps for bottlenecks.', 'Fix the highest-impact issues, then validate the affected URLs again.'],
    highlights: ['Crawlability and indexing', 'Speed and Core Web Vitals', 'HTTP and redirect checks', 'Sitemaps and robots rules'],
    sections: [
      {
        heading: 'What technical SEO tools help you diagnose',
        paragraphs: [
          'Technical SEO tools inspect the conditions that help search engines and visitors reach a page: HTTP responses, redirects, robots directives, canonical URLs, sitemap discovery, page performance, images, and structured data. They help locate observable problems; they do not replace a full site architecture or log-file review.',
          'Start with access and indexability, then review performance and page resources. Fix issues at their source and test representative URLs again after publishing.'
        ],
        bullets: ['Check response codes and redirect chains', 'Review robots.txt, noindex, and sitemap signals', 'Measure performance and Core Web Vitals with the appropriate data source', 'Validate structured data and image attributes']
      },
      {
        heading: 'Choose the checker that matches the issue',
        paragraphs: [
          'Use PageSpeed Insights when you need Lighthouse lab data and, where available, Chrome UX Report field data. Use the Page Speed Checker for its own response and resource checks. Use the Sitemap Analyzer for sitemap structure, the Robots.txt Generator to draft rules, and the HTTP Header Checker to inspect response headers. These tools answer different questions and their scores should not be treated as interchangeable.'
        ]
      },
      {
        heading: 'Prioritize fixes by impact and evidence',
        paragraphs: [
          'A warning is not automatically a ranking problem. Confirm the affected URL, understand whether the issue blocks access or changes the user experience, and prioritize fixes that affect important pages. Avoid changing robots rules or canonical tags across a site without checking the intended URL behavior.'
        ]
      }
    ],
    faqs: [
      { question: 'What is a technical SEO audit?', answer: 'A technical SEO audit reviews crawl access, indexability, redirects, canonical URLs, sitemaps, page performance, and other technical conditions that affect how pages can be fetched and processed.' },
      { question: 'Is PageSpeed Insights the same as a page speed checker?', answer: 'No. PageSpeed Insights combines Lighthouse lab analysis with field data from the Chrome UX Report when available. A separate page speed checker may measure response time, caching, resources, or other signals. Compare the underlying metrics, not just the scores.' },
      { question: 'Can a robots.txt file remove a page from Google?', answer: 'Robots.txt controls crawling, not guaranteed removal from the index. A blocked URL may still be known to a search engine. Use the appropriate noindex or access-control method for the outcome you need.' }
    ],
  },
  {
    slug: 'keyword-research-tools',
    title: 'Free Keyword Research Tools & Competitor Gap Analysis',
    seoTitle: 'Keyword Research & Gap Analysis Tools',
    description: 'Find keyword gaps, inspect search opportunities, review keyword usage, and plan content around search intent with free keyword research tools.',
    intro: 'Turn search demand into focused content decisions by identifying keyword gaps, analyzing density, and connecting queries to realistic content opportunities',
    keywords: ['free keyword research tools', 'keyword gap analyzer', 'keyword SEO tools', 'keyword opportunity tools'],
    categories: ['keywords', 'seo'],
    eyebrow: 'Keyword Research',
    howTo: ['Start with the query or keyword you want to understand.', 'Compare opportunities against existing content and competing pages.', 'Build content around search intent instead of forcing keywords into existing copy.'],
    highlights: ['Competitor keyword gaps', 'Search intent', 'Topic grouping', 'Content planning'],
    sections: [
      {
        heading: 'Start keyword research with the searcher’s task',
        paragraphs: [
          'Keyword research helps you understand the language people use when they need an answer, compare options, or complete a task. A useful list includes intent and business fit, not only estimated search volume. A broad term may attract many searches but be too competitive or unrelated to the page you can build.'
        ]
      },
      {
        heading: 'Use competitor gaps as research leads',
        paragraphs: [
          'A competitor keyword gap can reveal questions or topics that competing pages cover and your site does not. Review the actual search results before creating content. Remove branded terms that do not fit, group close variants with the same intent, and create a separate page only when the searcher needs a materially different answer.'
        ]
      },
      {
        heading: 'Build a keyword map before publishing',
        paragraphs: [
          'Assign one main search intent to each important page, then map supporting phrases to sections within that page. Link the research to an existing page when it already satisfies the intent; create a new page only when it adds something useful. Avoid repeating the same keyword list across multiple pages.'
        ]
      }
    ],
    faqs: [
      { question: 'What is a keyword gap?', answer: 'A keyword gap is a relevant search topic or query that competing sites appear to cover while your own site has little or no matching content. It is a lead to investigate, not proof that you should publish a new page.' },
      { question: 'Should I target the keyword with the highest search volume?', answer: 'Not automatically. Consider intent, competition, relevance to your audience, the quality of current results, and whether your page can provide a better answer.' },
      { question: 'How many keywords should one page target?', answer: 'Usually one primary intent with closely related supporting phrases. The right grouping depends on whether the same page can satisfy those searches well.' }
    ],
  },
  {
    slug: 'ai-seo-tools',
    title: 'Free AI SEO Tools for Content Analysis & Optimization',
    seoTitle: 'Free AI SEO Tools for Content Optimization',
    description: 'Explore free AI SEO tools for content optimization, rewriting, summarization, entity analysis, answer structure, and search-focused editing.',
    intro: 'Use AI-assisted tools to review content, clarify structure, summarize research, and improve the editing workflow. Treat generated suggestions as drafts that still need factual review and human judgment.',
    keywords: ['free AI SEO tools', 'AI SEO tools', 'AI content optimization tools', 'AI writing tools for SEO', 'AI content analysis'],
    categories: ['ai', 'geo'],
    eyebrow: 'AI + SEO',
    howTo: ['Use AI analysis to understand content, tone, entities, or answer structure.', 'Combine AI-assisted insights with SEO and evidence signals rather than relying on generated text alone.', 'Review the output for accuracy, originality, and usefulness before publishing.'],
    highlights: ['AI-assisted content review', 'Topic and entity analysis', 'Answer structure', 'Human editorial control'],
    sections: [
      {
        heading: 'What AI SEO tools can help you do',
        paragraphs: [
          'AI SEO tools can support tasks such as summarizing research, reviewing content structure, exploring entities, generating editing suggestions, and organizing draft material. The value is in reducing repetitive work while keeping factual decisions and editorial responsibility with the publisher.'
        ],
        bullets: ['Summarize source material before writing', 'Review headings and answer structure', 'Identify entities and related concepts', 'Create draft rewrites for human review']
      },
      {
        heading: 'How to evaluate the best AI SEO tools',
        paragraphs: [
          'Compare tools by the task they perform, the evidence they use, the controls they expose, and how easily a person can verify the output. Ask whether the tool uses live search data, a supplied page, a language model, or a simple deterministic rule. Those methods produce different kinds of results.'
        ]
      },
      {
        heading: 'Use AI without publishing generic content',
        paragraphs: [
          'Generated text should be checked for unsupported claims, missing sources, repetitive wording, and shallow coverage. Add original analysis, examples, first-hand testing, or useful data where you have it. Do not produce large numbers of near-identical pages just to target keyword variations.'
        ]
      }
    ],
    faqs: [
      { question: 'Can AI SEO tools guarantee higher Google rankings?', answer: 'No. AI tools can help with research and editing, but ranking depends on many factors including usefulness, relevance, technical eligibility, competition, and search systems.' },
      { question: 'Can AI-generated content rank in search?', answer: 'Content is evaluated by its usefulness and quality, not simply by whether AI helped create it. Review accuracy, originality, sourcing, and whether the page satisfies the visitor’s task.' },
      { question: 'What should I check before publishing AI-assisted content?', answer: 'Verify factual claims, add primary sources, remove repetition, check search intent, review headings and internal links, and ensure the result adds real value for readers.' }
    ],
  },
  {
    slug: 'content-seo-tools',
    title: 'Free Content SEO Tools for Readability, Headings & Links',
    seoTitle: 'Content SEO Tools for Readability',
    description: 'Improve article structure, readability, headings, internal links, search snippets, and on-page content quality with free content SEO tools.',
    intro: 'Improve the usefulness and structure of content with focused tools for readability, headings, links, snippets, and publishing-ready SEO details',
    keywords: ['free content SEO tools', 'content optimization tools', 'SEO writing tools', 'article optimization'],
    categories: ['content', 'text', 'internal-linking'],
    eyebrow: 'Content SEO',
    howTo: ['Analyze the structure and readability of the draft.', 'Strengthen internal links, headings, metadata, and search snippets.', 'Review the finished article as a reader first, then validate the SEO signals.'],
    highlights: ['Readable article structure', 'Clear headings', 'Contextual internal links', 'Useful search snippets'],
    sections: [
      {
        heading: 'Make content easy to read and act on',
        paragraphs: [
          'Content SEO is not a word-count exercise. A strong page answers the question clearly, uses headings that describe the sections, defines unfamiliar terms, and gives readers enough evidence and examples to make a decision. Readability tools can highlight difficult passages, but they cannot determine whether a page is genuinely useful.'
        ]
      },
      {
        heading: 'Improve headings and internal links',
        paragraphs: [
          'Use a descriptive H1 for the main topic and H2s for the major questions or stages in the task. Link to related resources where they help the reader continue, and use anchor text that explains the destination instead of repeating generic labels such as “click here”.'
        ]
      },
      {
        heading: 'Optimize the snippet without clickbait',
        paragraphs: [
          'A title and meta description should accurately summarize the page and set the right expectation. Include the main topic naturally, make the benefit clear, and avoid promises or claims the page does not support. Search engines may generate a different snippet depending on the query.'
        ]
      }
    ],
    faqs: [
      { question: 'Does longer content rank better?', answer: 'Not by itself. The right depth depends on the task. Add detail where it helps the reader understand or act, not to reach an arbitrary word count.' },
      { question: 'How many H1 headings should a page have?', answer: 'Use a clear main heading that identifies the page topic. More than one H1 is not automatically a penalty, but a clear hierarchy helps readers understand the structure.' },
      { question: 'Do meta descriptions directly improve rankings?', answer: 'Meta descriptions are not a direct ranking factor, but a relevant description can help users understand the page in search results. Search engines may choose another snippet for a query.' }
    ],
  },

  {
    slug: 'affiliate-marketing-tools',
    title: 'Free Affiliate Marketing Tools & Commission Calculators',
    seoTitle: 'Free Affiliate Marketing Tools',
    description: 'Use free affiliate marketing tools to estimate commissions, measure campaign ROI and profit, compare payout models, and understand EPC, RPM, ROAS, and break-even costs.',
    intro: 'Plan affiliate offers and measure campaign performance with transparent calculations. Estimate potential commissions, then assess campaign results after approvals, reversals, traffic spend, and operating costs.',
    keywords: ['affiliate marketing tools', 'affiliate commission calculator', 'affiliate ROI calculator', 'affiliate link checker', 'affiliate URL checker', 'affiliate link testing tool', 'affiliate marketing ROI calculator', 'affiliate campaign profit calculator', 'affiliate earnings calculator', 'affiliate EPC calculator', 'affiliate ROAS calculator', 'recurring affiliate commission calculator', 'affiliate revenue calculator'],
    categories: ['affiliate'],
    eyebrow: 'Affiliate Growth Toolkit',
    howTo: ['Use traffic, affiliate-click, and conversion assumptions to compare offer payout models.', 'For campaign analysis, enter clicks, tracked conversions, network approval rate, and commission reversals from one reporting period.', 'Include paid acquisition, content production, and operating costs before evaluating net profit, ROI, and break-even CPC.'],
    highlights: ['Eight commission payout models', 'EPC, RPM, and offer comparison', 'Campaign profit and ROI', 'Approval and reversal adjustments', 'Affiliate URL and redirect checks', 'Break-even CPC and cost per approved conversion'],
    sections: [
      {
        heading: 'Compare more than product-sale commissions',
        paragraphs: [
          'Affiliate programs can pay for sales (CPS), qualified leads (CPL), approved actions (CPA), app installs (CPI), or eligible clicks (CPC). Software and subscription programs may add recurring commissions, while some partnerships use revenue share or a hybrid bounty plus recurring payout. Choose the model that matches the program contract rather than treating every referral as a product sale.',
          'The same traffic can produce different outcomes under different payout rules. Compare the event that triggers payment, the commission amount, approval conditions, and whether a payout repeats over time.'
        ],
        bullets: ['One-time sales and fixed action payouts', 'Recurring subscriptions and revenue share', 'Hybrid bounty plus ongoing commission']
      },
      {
        heading: 'Understand EPC, RPM, and break-even click cost',
        paragraphs: [
          'Earnings per click (EPC) divides estimated commission by affiliate-link clicks. Revenue per thousand visits (RPM) relates commission to website traffic. Break-even cost per click estimates the maximum average acquisition cost the scenario could support before other operating expenses. These metrics use different denominators, so compare like with like.',
          'For recurring payouts, the calculator applies a selected projection horizon and a constant monthly churn assumption to one month of referrals. The result is a scenario based on the inputs, not a prediction of approved commissions.'
        ]
      },
      {
        heading: 'Verify program terms before choosing an offer',
        paragraphs: [
          'A commission percentage alone does not establish that a program is more valuable. Review attribution windows, eligible countries, lead qualification, approval rates, payment thresholds, refund and reversal rules, recurring-payment conditions, and promotion restrictions. Use actual analytics and approved network reports to replace estimates as soon as they are available.',
          'Keep a record of the source and date for payout information. Disclose affiliate relationships clearly near recommendations and links, and follow the requirements that apply to the markets and platforms where you publish.'
        ]
      }
    ],
    sections: [
      {
        heading: 'Check affiliate links before publishing',
        paragraphs: [
          'Affiliate links often pass through tracking domains and redirect services before reaching a merchant. A link can look correct in an article but still fail because a campaign has expired, a redirect is broken, or the destination no longer exists. Check important links before publishing and after changing a campaign or affiliate network.',
          'The Affiliate Link Checker reviews a small batch of URLs, traces their HTTP redirect chains, and reports the final destination, response status, HTTPS use, and common affiliate-style query parameters. A changed destination or a long redirect chain is a reason to review the link, not proof that the program is unsafe.'
        ],
        bullets: ['Check up to six affiliate URLs in one run', 'Review HTTP status codes and redirect hops', 'Inspect final destinations and HTTPS', 'Look for common attribution parameter names']
      }
    ],
    faqs: [
      { question: 'What does an affiliate link checker test?', answer: 'It checks whether a supplied URL can be reached, records its HTTP redirect chain and final destination, and flags HTTP rather than HTTPS links, long redirect paths, and common affiliate-style tracking parameter names.' },
      { question: 'Does a successful check guarantee affiliate tracking or commission?', answer: 'No. A reachable link does not prove that a network will attribute a click, accept a conversion, or pay a commission. Attribution cookies, account status, geographic eligibility, offer terms, and network reporting must be checked with the affiliate program.' },
      { question: 'What is an affiliate commission calculator?', answer: 'It estimates commissions from traffic, affiliate-link clicks, conversion assumptions, and a program’s payout terms. It can model sales, leads, actions, installs, clicks, recurring commissions, revenue share, and hybrid offers.' },
      { question: 'What is the difference between EPC and RPM?', answer: 'EPC is estimated commission divided by affiliate-link clicks. RPM is estimated commission per 1,000 website visits or another stated traffic denominator. Always check which denominator a report uses.' },
      { question: 'Can I calculate recurring SaaS affiliate commissions?', answer: 'Yes. Enter monthly customer value, commission rate, projection period, and estimated monthly churn. The result is a simplified cohort scenario; actual recurring commissions depend on retention and program rules.' },
      { question: 'Does this calculator guarantee affiliate earnings?', answer: 'No. It uses the values you enter and does not access affiliate networks, approve leads, verify sales, or know future traffic. Actual commissions can differ because of attribution, reversals, refunds, caps, and program terms.' },
      { question: 'How do I calculate affiliate campaign ROI?', answer: 'Subtract all campaign costs from net approved commission, then divide the result by total campaign costs and multiply by 100. Net commission should account for expected refunds or commission reversals.' },
      { question: 'What is the difference between affiliate ROI and ROAS?', answer: 'ROI compares net profit with the full campaign cost, including paid traffic and allocated operating costs. Commission ROAS compares net commission with paid traffic spend only, so the metrics answer different questions.' },
      { question: 'How do approval rates and reversals affect affiliate profit?', answer: 'Approval rates reduce tracked conversions to the portion expected to qualify for payment. Refunds and reversals then reduce gross commission. Using both assumptions gives a more cautious net commission estimate.' }
    ],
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

      {config.sections && config.sections.length > 0 && (
        <section className="mt-14 space-y-10" aria-label={config.title + ' guide'}>
          {config.sections.map((section) => (
            <article key={section.heading} className="max-w-4xl">
              <h2 className="text-xl font-bold tracking-tight">{section.heading}</h2>
              <div className="mt-3 space-y-3 text-sm leading-7 text-muted-foreground">
                {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              </div>
              {section.bullets && (
                <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                  {section.bullets.map((item) => (
                    <li key={item} className="rounded-xl border border-border bg-card/50 px-4 py-3 text-sm">{item}</li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </section>
      )}

      {config.faqs && config.faqs.length > 0 && (
        <section className="mt-14 max-w-4xl" aria-label="Frequently asked questions">
          <h2 className="text-2xl font-bold tracking-tight">Frequently asked questions</h2>
          <div className="mt-5 divide-y divide-border border-y border-border">
            {config.faqs.map((faq) => (
              <article key={faq.question} className="py-5">
                <h3 className="font-semibold">{faq.question}</h3>
                <p className="mt-2 text-sm leading-7 text-muted-foreground">{faq.answer}</p>
              </article>
            ))}
          </div>
        </section>
      )}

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
