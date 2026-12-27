/**
 * Shared free-tool conversion components (Phase 10 §23–27).
 *
 * ToolResultCTA: every result ends with a result + explanation + ONE
 * tool-specific next action (never a generic blob). Anonymous visitors go
 * to /signup?from=tool-<slug> with their result summarized; the signup
 * page stores a seed the Command Center picks up for the first-value
 * moment. No sensitive data ever enters URLs or storage.
 *
 * RelatedTools: contextual cross-navigation inside the same topical
 * cluster (internal linking without a link farm).
 */

'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { ALL_TOOLS } from '@/lib/free-tools/tool-registry';
import { trackToolEvent, stashToolSeed } from '@/lib/free-tools/tracking';

export interface ToolCta {
  headline: string;
  body: string;
  button: string;
  /** Dashboard tab the seed opens after signup. */
  tab: string;
}

/** Tool-specific CTAs (§25). Copy matches the detected result, not a template. */
export const TOOL_CTAS: Record<string, ToolCta> = {
  'seo-page-audit': {
    headline: 'Fix these issues automatically',
    body: 'The Growth Engine turns audit failures into ranked opportunities and applies the safe fixes for you',
    button: 'Fix my page automatically',
    tab: 'opportunities',
  },
  'content-opportunity-analyzer': {
    headline: 'Build my content opportunity plan',
    body: 'Turn this gap analysis into a prioritized content plan with briefs you can generate in one click',
    button: 'Build my content plan',
    tab: 'generate-article',
  },
  'keyword-gap-analyzer': {
    headline: 'Find my competitor gaps',
    body: 'Track the competitor and get evidence-backed counterattack moves for every keyword they own',
    button: 'Find my competitor gaps',
    tab: 'competitors',
  },
  'internal-link-finder': {
    headline: 'Manage this in your Link Library',
    body: 'Keep every internal-link suggestion with the articles they belong to — reviewed, never auto-spammed',
    button: 'Organize my links',
    tab: 'link-library',
  },
  'ai-entity-graph': {
    headline: 'Improve my citation readiness',
    body: 'Measure this page against the 8-factor readiness model and close the exact gaps AI answers reward',
    button: 'Improve citation readiness',
    tab: 'ai-visibility',
  },
  'keyword-density': {
    headline: 'Turn this keyword into a ranking plan',
    body: 'Score the keyword for intent and revenue potential, then build the article around it',
    button: 'Score my keyword',
    tab: 'keywords',
  },
  'meta-tag-generator': {
    headline: 'Apply winning metadata in one click',
    body: 'Missing meta descriptions become ranked opportunities with versioned one-click apply',
    button: 'Fix metadata automatically',
    tab: 'opportunities',
  },
  'seo-title-analyzer': {
    headline: 'Rewrite this title to rank',
    body: 'Generate a title built around your keyword, character limits, and what actually ranks for this query',
    button: 'Generate a better title',
    tab: 'generate-article',
  },
  'readability-analyzer': {
    headline: 'Rewrite for readers and rankings',
    body: 'The article engine writes at the right grade level for your audience — then optimizes it for search',
    button: 'Rewrite this content',
    tab: 'generate-article',
  },
  'schema-validator': {
    headline: 'Fix schema errors across my site',
    body: 'Schema failures become ranked technical opportunities with the exact fix attached',
    button: 'Fix my structured data',
    tab: 'opportunities',
  },
  'robots-txt-generator': {
    headline: 'Keep technical SEO on autopilot',
    body: 'Indexing issues, robots conflicts, and sitemap problems get detected and fixed before they cost rankings',
    button: 'Automate technical SEO',
    tab: 'autopilot',
  },
  'word-counter': {
    headline: 'Turn this text into a ranking article',
    body: 'Build a full SEO article around this topic — structured, optimized, and ready to publish',
    button: 'Write my article',
    tab: 'generate-article',
  },
  'ai-content-detector': {
    headline: 'Humanize and publish with confidence',
    body: 'The editor rewrites AI-assisted drafts into natural, on-brand prose that survives review',
    button: 'Humanize my draft',
    tab: 'editor',
  },
  'ai-rewriter': {
    headline: 'Repurpose this across every channel',
    body: 'One article becomes native variants for social, email, and video — distributed automatically',
    button: 'Repurpose my content',
    tab: 'distribute',
  },
  'ai-summarizer': {
    headline: 'Summarize at content-pipeline scale',
    body: 'Auto-generate briefs, TL;DRs, and meta descriptions for your whole library',
    button: 'Summarize my library',
    tab: 'history',
  },
  'ai-tone-analyzer': {
    headline: 'Lock in a consistent brand voice',
    body: 'Save this as your Brand Voice and every generated article matches it automatically',
    button: 'Save my brand voice',
    tab: 'agency',
  },
  'page-speed-checker': {
    headline: 'Fix performance before it costs rankings',
    body: 'Core Web Vitals issues become ranked technical opportunities with effort estimates',
    button: 'Fix my page speed',
    tab: 'opportunities',
  },
  'pagespeed-insights': {
    headline: 'Turn lab data into ranked fixes',
    body: 'Every failed Lighthouse audit becomes an opportunity with evidence and a safe one-click apply',
    button: 'Fix my Lighthouse issues',
    tab: 'opportunities',
  },
  'redirect-checker': {
    headline: 'Catch redirect chains automatically',
    body: 'Redirect loops and chains get flagged as technical opportunities before they bleed link equity',
    button: 'Audit my redirects',
    tab: 'opportunities',
  },
  'http-header-checker': {
    headline: 'Automate header and security checks',
    body: 'Missing caching, security, and SEO headers are monitored continuously on your connected sites',
    button: 'Monitor my headers',
    tab: 'connected-sites',
  },
  'affiliate-link-checker': {
    headline: 'Keep referral links healthy',
    body: 'Review link reachability and redirect destinations before sharing campaigns, then verify attribution in your affiliate network.',
    button: 'Review affiliate links',
    tab: 'affiliate-campaigns',
  },
  'broken-link-checker': {
    headline: 'Fix broken links before Google sees them',
    body: 'Broken links become ranked recovery opportunities with replacement suggestions',
    button: 'Fix my broken links',
    tab: 'decay',
  },
  'sitemap-analyzer': {
    headline: 'Keep your sitemap crawl-ready',
    body: 'Sitemap errors, orphans, and indexing gaps surface as prioritized technical fixes',
    button: 'Audit my sitemap',
    tab: 'opportunities',
  },
  'index-status-checker': {
    headline: 'Know your indexing health daily',
    body: 'Track indexed pages, exclusions, and IndexNow filing from one dashboard',
    button: 'Track my indexing',
    tab: 'analytics',
  },
  'indexnow-pinger': {
    headline: 'Never file manually again',
    body: 'IndexNow auto-filing is built into every publishing workflow — updated URLs get filed instantly',
    button: 'Automate IndexNow filing',
    tab: 'autopilot',
  },
  'image-seo-analyzer': {
    headline: 'Fix image SEO at scale',
    body: 'Missing alt text and heavy images become ranked fixes applied across your library',
    button: 'Fix my image SEO',
    tab: 'opportunities',
  },
  'heading-structure-analyzer': {
    headline: 'Generate perfectly structured articles',
    body: 'Every article ships with a search-friendly heading hierarchy built in',
    button: 'Generate a structured article',
    tab: 'generate-article',
  },
  'anchor-text-analyzer': {
    headline: 'Build a natural link profile',
    body: 'Anchor distribution is analyzed per article so internal links stay natural, never spammy',
    button: 'Analyze my anchors',
    tab: 'link-library',
  },
  'email-subject-grader': {
    headline: 'Distribute every article by email',
    body: 'Generate newsletter variants of each article — subject lines included and graded',
    button: 'Distribute by email',
    tab: 'distribute',
  },
  'open-graph-preview': {
    headline: 'Win the click everywhere you share',
    body: 'Social cards are generated and previewed automatically for every article you publish',
    button: 'Generate my social cards',
    tab: 'distribute',
  },
  'serp-snippet-preview': {
    headline: 'Own this snippet in search',
    body: 'Titles and metas are optimized against live SERP data — not guesses',
    button: 'Optimize my snippet',
    tab: 'generate-article',
  },
  'faq-schema-generator': {
    headline: 'Add FAQ schema to every article',
    body: 'FAQ blocks with valid JSON-LD are generated into articles automatically',
    button: 'Generate FAQ content',
    tab: 'generate-article',
  },
  'article-schema-generator': {
    headline: 'Schema-rich articles, automatically',
    body: 'Article JSON-LD is embedded correctly on every post you publish through BlogPilot',
    button: 'Publish schema-rich articles',
    tab: 'connected-sites',
  },
  'breadcrumb-schema-generator': {
    headline: 'Fix breadcrumbs site-wide',
    body: 'Breadcrumb schema is validated and applied across your connected sites',
    button: 'Fix my breadcrumbs',
    tab: 'connected-sites',
  },
  'schema-markup-generator': {
    headline: 'Build consistent entity markup',
    body: 'Turn this free schema output into a reusable entity and page-markup workflow across your connected content',
    button: 'Manage my structured data',
    tab: 'connected-sites',
  },
  'citation-source-checker': {
    headline: 'Strengthen evidence across my pages',
    body: 'Track citation and source-readiness gaps as ranked content opportunities inside BlogPilot',
    button: 'Improve my evidence profile',
    tab: 'ai-visibility',
  },
  'geo-compare': {
    headline: 'Turn page gaps into a prioritized GEO plan',
    body: 'Use the strongest observable differences as a checklist for improving your connected content without copying another publisher',
    button: 'Improve my GEO gaps',
    tab: 'ai-visibility',
  },
  'ai-answer-optimizer': {
    headline: 'Turn answer structure into a publishing workflow',
    body: 'Keep direct answers, evidence, and structure consistent across generated and edited articles',
    button: 'Build better answers',
    tab: 'generate-article',
  },
  'json-formatter': {
    headline: 'Validate schema without the guesswork',
    body: 'Paste your JSON-LD into the Schema Validator and catch errors before Google does',
    button: 'Validate my JSON-LD',
    tab: 'opportunities',
  },
  'base64-tool': {
    headline: 'Back to growing your site',
    body: 'The Growth Engine handles SEO, content, and monetization while you focus on the work',
    button: 'Open the Growth Engine',
    tab: 'opportunities',
  },
  'text-case-converter': {
    headline: 'Back to growing your site',
    body: 'The Growth Engine handles SEO, content, and monetization while you focus on the work',
    button: 'Open the Growth Engine',
    tab: 'opportunities',
  },
  'url-encoder': {
    headline: 'Back to growing your site',
    body: 'The Growth Engine handles SEO, content, and monetization while you focus on the work',
    button: 'Open the Growth Engine',
    tab: 'opportunities',
  },
  'url-slug-generator': {
    headline: 'Publish with perfect slugs every time',
    body: 'Slugs, titles, and structure are optimized automatically in every generated article',
    button: 'Generate an optimized article',
    tab: 'generate-article',
  },
  'utm-builder': {
    headline: 'Track campaigns without spreadsheets',
    body: 'Affiliate campaigns track clicks and revenue natively — no UTM hand-maintenance',
    button: 'Set up campaign tracking',
    tab: 'affiliate-campaigns',
  },
};

const FALLBACK_CTA: ToolCta = {
  headline: 'Run this through the Growth Engine',
  body: 'Turn this result into ranked opportunities with evidence, effort estimates, and safe one-click execution',
  button: 'Open the Growth Engine',
  tab: 'opportunities',
};

export function ToolResultCTA({
  tool,
  resultSummary,
}: {
  /** Registry slug of the tool. */
  tool: string;
  /** One honest line about THIS result (counts, score). Shown + seeded. */
  resultSummary: string;
}) {
  const cta = TOOL_CTAS[tool] ?? FALLBACK_CTA;
  const summary = resultSummary.slice(0, 300);
  const href = `/signup?from=tool-${tool}`;

  // The CTA only renders once a real result exists, so its mount IS the
  // funnel's result_generated event — no per-page wiring needed.
  useEffect(() => {
    trackToolEvent(tool, 'result_generated');
  }, [tool]);

  const onClick = () => {
    trackToolEvent(tool, 'cta_clicked');
    stashToolSeed({ tool, summary, tab: cta.tab });
  };
  return (
    <section aria-label="Next step" data-reveal className="relative overflow-hidden rounded-3xl border border-[#111614]/15 bg-[#111614] p-7 text-white shadow-[0_28px_70px_-40px_rgba(18,51,62,.55)]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(28rem_18rem_at_88%_-20%,rgba(17,168,154,.28),transparent_70%),radial-gradient(22rem_16rem_at_0%_120%,rgba(211,154,79,.22),transparent_70%)]" aria-hidden="true" />
      <div className="relative">
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.17em] text-[#9FC4B0]">Your result</p>
        <p className="mt-1.5 text-sm text-white/85">{summary}</p>
        <h2 className="font-story mt-5 text-2xl font-medium tracking-[-0.03em] sm:text-3xl">{cta.headline}</h2>
        <p className="mt-2 max-w-xl text-sm leading-7 text-white/70">{cta.body}</p>
        <Link
          href={href}
          onClick={onClick}
          data-magnetic="8"
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#FFFFFF] px-6 py-3 text-sm font-bold text-[#111614] shadow-[0_14px_34px_-16px_rgba(0,0,0,.6)] transition hover:bg-white"
        >
          {cta.button} <ArrowRight className="size-4" />
        </Link>
        <p className="mt-3 text-[11px] text-white/55">Free to start — 10 credits included, no card required</p>
      </div>
    </section>
  );
}

export function RelatedTools({ tool, category, count = 3 }: { tool: string; category: string; count?: number }) {
  const related = ALL_TOOLS.filter((t) => t.slug !== tool && t.category === category).slice(0, count);
  if (related.length === 0) return null;
  return (
    <section aria-label="Related tools" data-reveal className="site-card p-6">
      <h2 className="text-base font-bold text-[#111614]">Keep going with related tools</h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-3">
        {related.map((t) => (
          <li key={t.slug}>
            <Link
              href={t.href}
              className="block rounded-2xl border border-border bg-card/60 p-4 transition hover:-translate-y-0.5 hover:border-[#1D4B37]/35 hover:bg-card"
            >
              <p className="text-sm font-semibold">{t.title}</p>
              <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{t.description}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ToolFaq({ faqs }: { faqs: Array<{ q: string; a: string }> }) {
  if (faqs.length === 0) return null;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
  return (
    <section aria-label="Frequently asked questions" data-reveal className="site-card p-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <h2 className="text-base font-bold text-[#111614]">Frequently asked questions</h2>
      <dl className="mt-3 space-y-3">
        {faqs.map((f) => (
          <div key={f.q}>
            <dt className="text-sm font-semibold">{f.q}</dt>
            <dd className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{f.a}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
