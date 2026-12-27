import Link from 'next/link';
import { ALL_TOOLS } from '@/lib/free-tools/tool-registry';
import type { ToolCategory } from '@/lib/free-tools/types';

const CATEGORY_HUBS: Partial<Record<ToolCategory, { slug: string; label: string; focus: string }>> = {
  affiliate: { slug: 'affiliate-marketing-tools', label: 'Affiliate Marketing Tools', focus: 'commission models, offer economics, publisher growth, and conversion measurement' },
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

type ToolGuide = {
  intro: string;
  checks: string[];
  steps: string[];
  limitation: string;
};

const TOOL_GUIDES: Record<string, ToolGuide> = {
  'affiliate-link-checker': {
    intro: 'Review affiliate URLs before publishing by checking whether they respond, where their redirect chains lead, and whether the final destination uses HTTPS.',
    checks: ['HTTP response status and redirect chain', 'Final destination URL and host changes', 'HTTPS on the original and final URL', 'Common affiliate-style query parameters'],
    steps: ['Paste up to six affiliate URLs, one per line. URLs without a scheme are treated as HTTPS.', 'Run the check and review the final response status for each link.', 'Inspect any long redirect chain, destination change, HTTP link, or failed request.', 'Open the destination and confirm attribution and offer terms with your affiliate network.'],
    limitation: 'A reachable URL is not proof that a network will attribute clicks or approve commissions. Some programs encode tracking in path tokens or cookies rather than recognizable query parameters; this checker cannot verify account status, cookies, geographic eligibility, or payouts.'
  },
  'affiliate-roi-calculator': {
    intro: 'Evaluate a completed or planned affiliate campaign using reported clicks, tracked conversions, approval rates, commission reversals, and the full cost of acquiring and producing the traffic.',
    checks: ['Approved versus rejected conversions', 'Gross commission less refunds and reversals', 'Net profit, ROI, commission ROAS, and EPC', 'Cost per approved conversion and break-even CPC'],
    steps: ['Use affiliate clicks and tracked conversions from the same reporting period.', 'Enter the network approval rate and an estimate of refunds or commission reversals.', 'Choose percentage-of-sale or fixed payout, then enter paid traffic and operating costs.', 'Review ROI and break-even metrics; replace assumptions with finalized network figures when available.'],
    limitation: 'This calculator does not connect to affiliate networks or verify transactions. It evaluates the figures you provide; final approval, attribution, currency conversion, tax, and payout rules remain with the relevant program.'
  },
  'affiliate-commission-calculator': {
    intro: 'Estimate the economics of a referred-traffic cohort using your own visits, outbound click rate, conversion assumptions, and the affiliate program’s published payout terms.',
    checks: ['CPS, CPL, CPA, CPI, and CPC payout structures', 'Recurring subscription and revenue-share scenarios', 'Hybrid one-time bounty plus recurring commission', 'Estimated EPC, RPM, net scenario, and break-even CPC'],
    steps: ['Enter monthly visits and the share of visitors who click an affiliate link.', 'Choose the program’s actual commission model and enter its payout terms.', 'For recurring offers, set a projection period and a realistic monthly churn assumption.', 'Compare up to three offers, then verify assumptions against approved network reports and the program contract.'],
    limitation: 'This is a scenario calculator, not a revenue forecast. Actual commissions depend on attribution, approval, reversals, refunds, caps, eligibility, and program terms. Recurring estimates use a simplified constant-churn assumption.'
  },
  'geo-audit': {
    intro: 'A GEO audit reviews observable page signals that affect whether an AI-powered search or answer system can fetch, interpret, and verify a public page.',
    checks: ['Public fetch and indexability signals', 'Answer structure and visible page text', 'Entity clarity and structured data', 'Source links and citation-readiness signals'],
    steps: ['Enter one canonical public URL and run the audit.', 'Review each finding and open the focused crawler, entity, or citation checker when you need more detail.', 'Fix the source page, publish the change, and rerun the audit to compare the observable signals.'],
    limitation: 'The audit is a page-readiness diagnostic. It does not report actual ChatGPT, Gemini, or Google AI citations and cannot predict or guarantee that a page will be selected as a source.'
  },
  'ai-citation-readiness': {
    intro: 'Citation readiness is about making important statements understandable and traceable: clear answers, named entities, visible sources, dates, and evidence around factual claims.',
    checks: ['Whether the page answers a defined question', 'Visible source and evidence links', 'Dates, figures, attribution, and entity clarity', 'Readable structure around key claims'],
    steps: ['Choose a public page with claims you want readers to verify.', 'Review which claims have visible, relevant sources and enough context.', 'Add primary references and explain the scope or date of important figures before retesting.'],
    limitation: 'A readiness check does not query live answer engines or confirm that any model cited the page. Citation behavior varies by engine and query.'
  },
  'ai-crawler-checker': {
    intro: 'The AI Crawler Checker inspects public crawler and page-access signals, including robots rules, noindex hints, sitemap discovery, and basic fetchability.',
    checks: ['Crawler-specific robots.txt rules', 'Noindex and page-access signals', 'Sitemap discovery', 'Basic public URL fetchability'],
    steps: ['Enter the public URL or site location supported by the checker.', 'Review the rules that apply to each crawler separately.', 'Change robots or page-access settings only after deciding which crawlers you intend to allow.'],
    limitation: 'Allowing a crawler is not a ranking or citation signal by itself. Search/retrieval crawlers and model-training crawlers can have different purposes, so do not allow every bot by default.'
  },
  'ai-content-structure': {
    intro: 'Clear content structure helps readers and automated systems identify the topic, find direct answers, and understand the relationship between sections.',
    checks: ['Heading hierarchy and section coverage', 'Answer-oriented passages in visible HTML', 'Links and structured-data context', 'Potential extractability barriers'],
    steps: ['Analyze a public page or supported content input.', 'Identify sections that bury the answer or use vague headings.', 'Rewrite the section with a direct response, then add supporting details and sources.'],
    limitation: 'A structured page is easier to interpret but structure alone does not make content authoritative or guarantee inclusion in AI answers.'
  },
  'ai-answer-optimizer': {
    intro: 'Answer-first writing gives a reader a direct response near the question, then provides the evidence, context, and caveats needed to use that answer correctly.',
    checks: ['Directness of the opening answer', 'Question-led headings and section order', 'Scannable lists and supporting context', 'Evidence and caveats around factual claims'],
    steps: ['Start with one real question from your audience.', 'Put a concise, complete answer immediately below the relevant heading.', 'Add examples, evidence, and limitations; remove filler that does not help the reader.'],
    limitation: 'No answer format or word count guarantees a featured snippet or AI citation. Accuracy and usefulness matter more than formatting tricks.'
  },
  'geo-compare': {
    intro: 'Use GEO Page Comparison to compare two public pages against the same observable technical, structure, entity, and evidence signals.',
    checks: ['Differences in crawl and technical health', 'Answer structure and visible content', 'Citation and source-readiness signals', 'Page-level gaps that can be verified'],
    steps: ['Enter two comparable public URLs.', 'Compare the findings rather than assuming the higher score is automatically better.', 'Prioritize differences that affect clarity, access, evidence, or usefulness.'],
    limitation: 'This compares page signals, not live AI-engine outputs, backlink authority, or actual citations. A score difference is not proof that one page will rank or be cited higher.'
  },
  'geo-score': {
    intro: 'The GEO Score Calculator summarizes a defined set of technical, AI-search readiness, and citation-readiness checks for a public page.',
    checks: ['Technical access and indexability inputs', 'AI-search content and structure signals', 'Citation and evidence-readiness inputs', 'The component signals behind the summary score'],
    steps: ['Enter the page information requested by the calculator.', 'Read the component-level findings as well as the overall score.', 'Fix a concrete issue and rerun the check to see which input changed.'],
    limitation: 'The BlogPilot GEO score is a product diagnostic, not an official Google, OpenAI, or other AI-provider metric. It is not a probability of citation or a ranking prediction.'
  },
  'citation-source-checker': {
    intro: 'A source check helps reviewers see whether important claims have visible references, clear attribution, and enough context to be verified.',
    checks: ['Visible outbound source links', 'Author and date signals', 'Figures and factual claims with traceable evidence', 'Source visibility in the page content'],
    steps: ['Run the checker on a public article or resource.', 'Review important claims that appear unsupported or weakly attributed.', 'Link to the strongest primary source and add date, unit, or scope where necessary.'],
    limitation: 'Visible links are not an endorsement of source quality. Review the cited source itself and make sure it supports the exact claim.'
  },
  'entity-consistency': {
    intro: 'Entity consistency checks whether a page communicates a stable organization, product, or person identity across visible page details and machine-readable metadata.',
    checks: ['Organization and product names', 'Open Graph identity signals', 'JSON-LD entity properties', 'Missing or conflicting identity values'],
    steps: ['Run the check on a representative public page.', 'Compare the visible brand identity with its metadata.', 'Correct conflicting names, URLs, and entity references at their source.'],
    limitation: 'Consistent markup clarifies what a page says about an entity; it does not independently establish reputation, authority, or knowledge-graph inclusion.'
  },
  'seo-page-audit': {
    intro: 'An on-page SEO audit checks the page elements that help search engines and visitors understand a page: its title, description, headings, images, links, and structured data.',
    checks: ['Title tag and meta description', 'Heading structure and page content', 'Image alternatives and links', 'Structured data and observable on-page signals'],
    steps: ['Enter the canonical page URL.', 'Review the prioritized findings and open the relevant focused checker.', 'Update the page and rerun the audit after the changes are published.'],
    limitation: 'An on-page audit is not a complete SEO strategy, backlink analysis, or a guarantee of ranking. The score summarizes only the checks the tool performs.'
  },
  'keyword-gap-analyzer': {
    intro: 'A keyword gap analysis compares the search terms associated with competing sites to help identify relevant topics your site may not cover yet.',
    checks: ['Competitor domains and target terms', 'Queries that appear to be missing from your coverage', 'Potential topics to validate against audience intent', 'Opportunity signals returned by the analysis'],
    steps: ['Enter your domain and relevant competitor domains.', 'Review the candidate gaps and remove terms unrelated to your product or audience.', 'Group close variants by intent before assigning them to an existing or new page.'],
    limitation: 'A keyword gap is a research lead, not proof of demand or a promise of traffic. Validate each opportunity before creating a page.'
  },
  'pagespeed-insights': {
    intro: 'PageSpeed Insights combines Lighthouse lab testing with Chrome UX Report field data when a URL has eligible real-user data. It helps you investigate performance and Core Web Vitals.',
    checks: ['Lighthouse lab metrics and diagnostics', 'LCP, INP, and CLS field data when available', 'Performance, accessibility, best practices, and SEO categories', 'Opportunities and diagnostics reported by Lighthouse'],
    steps: ['Enter one public page URL and choose the device context you want to review.', 'Read field data separately from lab data; they describe different measurement conditions.', 'Prioritize the largest verified bottlenecks, make a change, and test the same URL and device again.'],
    limitation: 'A Lighthouse score is a lab result, not a guarantee of real-user performance. CrUX field data may be unavailable for low-traffic URLs and can differ by device and reporting period.'
  },
  'page-speed-checker': {
    intro: 'The Page Speed & Performance Checker reviews response and delivery signals such as server response time, caching, compression, redirects, and resource size.',
    checks: ['Initial response time and HTTP status', 'Compression and cache headers', 'Redirect chain behavior', 'Transferred resource size and related checks'],
    steps: ['Enter the public URL you want to inspect.', 'Review the individual delivery signals rather than relying only on the overall grade.', 'Fix confirmed server, caching, or resource issues and rerun the same URL.'],
    limitation: 'This tool does not replace Lighthouse or real-user Core Web Vitals data. Response time and resource checks are not the same as LCP, INP, or CLS.'
  },
  'image-seo-analyzer': {
    intro: 'Image SEO checks help you review whether images have useful alternative text, descriptive filenames, appropriate dimensions, and efficient loading behavior.',
    checks: ['Missing or weak alt attributes', 'Descriptive filenames and image context', 'Image dimensions and file size', 'Lazy-loading and duplicate-image signals'],
    steps: ['Enter a public page that contains the images you want to review.', 'Check whether each image is informative or decorative before adding alternative text.', 'Use concise, accurate alt text for meaningful images and optimize the source file when necessary.'],
    limitation: 'Alt text should describe an image’s purpose in context, not repeat keywords. Decorative images may appropriately use empty alt text; automated checks cannot fully infer editorial intent.'
  },
  'sitemap-analyzer': {
    intro: 'An XML sitemap analyzer helps you inspect the URLs a site is explicitly listing for search-engine discovery and review basic sitemap structure.',
    checks: ['Sitemap format and accessible URL location', 'URL count and sitemap index structure', 'Last-modified values when provided', 'Duplicate or inconsistent URL entries'],
    steps: ['Enter the sitemap URL or supported sitemap index.', 'Review the discovered URLs and compare them with the canonical pages you intend to expose.', 'Fix invalid, redirected, duplicate, or non-canonical entries in the source sitemap.'],
    limitation: 'A sitemap is a discovery hint, not a guarantee of crawling or indexing. Include canonical, indexable URLs that return the intended page.'
  },
  'robots-txt-generator': {
    intro: 'A robots.txt generator helps you draft crawler directives for public site paths and sitemap locations. Robots rules control crawling and should be reviewed carefully.',
    checks: ['User-agent groups and rule syntax', 'Allow and Disallow path patterns', 'Sitemap declarations', 'Potential conflicts with important public routes'],
    steps: ['Decide which crawler groups and site sections need explicit rules.', 'Generate the draft and inspect every Disallow rule against the URLs you want indexed.', 'Publish the file at the site root and test important pages after deployment.'],
    limitation: 'Robots.txt is not a privacy or access-control mechanism, and blocking crawling is not the same as removing a URL from an index. Never block an important public page by accident.'
  },
  'schema-markup-generator': {
    intro: 'A Schema.org JSON-LD generator creates structured data that describes entities and page content already visible to visitors.',
    checks: ['Organization, Person, WebSite, WebPage, or Article fields', 'Required and recommended properties for the chosen type', 'Stable names, URLs, and entity references', 'Whether generated claims match the visible page'],
    steps: ['Choose the schema type that accurately describes the page.', 'Enter only details that you can verify and that appear on the page where required.', 'Validate the JSON-LD and test the published URL after adding it.'],
    limitation: 'Structured data does not guarantee rich results, rankings, or AI citations. Do not add properties that are not supported by visible page content.'
  },
  'schema-validator': {
    intro: 'A schema markup validator helps identify syntax errors and structural problems in JSON-LD or supported microdata before you publish or troubleshoot structured data.',
    checks: ['JSON-LD parsing and syntax', 'Schema types and property names', 'Missing or incorrectly typed values', 'Potential eligibility hints for supported rich-result types'],
    steps: ['Paste the markup or provide the page input supported by the validator.', 'Fix parse errors and properties that do not match the selected type.', 'Validate the published URL and use Google’s rich-results tools where eligibility is relevant.'],
    limitation: 'Valid Schema.org markup is not the same as eligibility for a Google rich result. Google supports only selected features and may choose not to show an enhancement.'
  },
  'seo-title-analyzer': {
    intro: 'A title and meta description analyzer reviews the text that may represent a page in search snippets and social previews.',
    checks: ['Title and description length indicators', 'Presence of the target topic in natural wording', 'Open Graph title and description values', 'Clarity, duplication, and snippet expectations'],
    steps: ['Enter the page URL or metadata you want to review.', 'Check whether the title clearly names the page topic and whether the description accurately summarizes the benefit.', 'Rewrite vague or repetitive copy and preview the result before publishing.'],
    limitation: 'Character limits are editorial guidance, not hard Google ranking rules. Search engines may rewrite titles or snippets for a specific query.'
  },
  'broken-link-checker': {
    intro: 'A broken link checker reviews links on a page and helps identify destinations that return errors or unexpected HTTP status codes.',
    checks: ['Internal and external link destinations', 'HTTP status codes returned during the check', 'Anchor text and source locations', 'Potential broken or redirected destinations'],
    steps: ['Enter a public page URL that you are authorized to inspect.', 'Review each reported link and open the destination to confirm whether the problem is persistent.', 'Update, replace, or remove links that are genuinely broken and rerun the check.'],
    limitation: 'Temporary blocks, rate limits, authentication, and bot protection can affect automated link checks. Confirm a reported failure before editing a live page.'
  }
};

const CATEGORY_GUIDANCE: Record<string, { why: string; checks: string[] }> = {
  affiliate: { why: 'It helps publishers model different affiliate payout structures before comparing programs or planning campaigns.', checks: ['Traffic-to-click and click-to-action assumptions', 'One-time, recurring, revenue-share, and hybrid payouts', 'EPC, RPM, traffic cost, and break-even click economics'] },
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
  const specificGuide = TOOL_GUIDES[slug];
  const checks = specificGuide?.checks ?? guidance.checks;
  const steps = specificGuide?.steps ?? [
    'Run the check using the public page, text, keyword, or input requested by the tool.',
    'Review the evidence and separate measured findings from assumptions.',
    'Update the source page or content, then rerun the check to validate the change.'
  ];

  return (
    <section className="mx-auto mt-12 max-w-4xl space-y-6" aria-label="Tool guide">
      <header data-reveal>
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.17em] text-brand">SEO guide</p>
        <h2 className="font-story mt-2 text-3xl font-medium tracking-[-0.035em] text-[#111614] sm:text-4xl">
          {specificGuide ? `How to use ${tool.title}` : `How to use ${tool.title}`}
        </h2>
        <p className="mt-3 max-w-2xl text-[15px] leading-7 text-muted-foreground">{specificGuide?.intro ?? `${tool.description} ${guidance.why}`}</p>
      </header>

      <div className="grid gap-5 md:grid-cols-2">
        <article data-reveal style={{ '--reveal-delay': '60ms' } as React.CSSProperties} className="site-card p-6">
          <h3 className="text-base font-bold text-[#111614]">What this tool helps you check</h3>
          <ul className="mt-4 space-y-3 text-sm leading-6 text-muted-foreground">
            {checks.map((item) => (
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
            {steps.map((step, index) => <li key={step}><strong className="text-foreground">{index + 1}. </strong>{step}</li>)}
          </ol>
          {specificGuide?.limitation && (
            <p className="mt-5 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-xs leading-6 text-muted-foreground">
              <strong className="text-foreground">What this result does not prove: </strong>{specificGuide.limitation}
            </p>
          )}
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
