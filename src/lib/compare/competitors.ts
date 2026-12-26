import { ALL_TOOLS } from '@/lib/free-tools/tool-registry';

/**
 * Comparison page data (Phase 12 §19–20). Every competitor claim must be
 * high-level, widely documented positioning — never a fabricated weakness,
 * price, or metric. Unknowns are marked unavailable. Our own facts mirror
 * billing.ts and the tool registry exactly.
 */

export interface CompetitorFacts {
  slug: string;
  competitor: string;
  competitorTagline: string;
  /** Widely-known positioning (2–4 bullets). */
  knownFor: string[];
  /** Where they are strongest (fair framing). */
  theirStrengths: string[];
  /** Honest BlogPilot limitations vs this competitor. */
  ourLimitations: string[];
  /** Where BlogPilot wins on verified product facts. */
  ourStrengths: string[];
  bestForThem: string;
  bestForUs: string;
  faq: Array<{ q: string; a: string }>;
}

export const BLOGPILOT_FACTS = {
  price: 'Starter $29/mo · Pro $79/mo · Agency $199/mo',
  credits: '50 / 200 / 2,000 AI credits per month',
  sites: '3 / 15 / unlimited connected sites',
  languages: '9 article generation languages',
  freeTools: `${ALL_TOOLS.length} free SEO tools, no signup required`,
  trial: '10 free credits, no card required',
} as const;

export const COMPARISONS: Record<string, CompetitorFacts> = {
  'blogpilot-vs-surfer': {
    slug: 'blogpilot-vs-surfer',
    competitor: 'Surfer',
    competitorTagline: 'On-page optimization with a real-time Content Score editor.',
    knownFor: [
      'Content Editor that scores drafts against top-ranking pages as you write',
      'SERP Analyzer for studying why pages rank',
      'Keyword research and content audit workflows',
    ],
    theirStrengths: [
      'Deep, focused on-page modeling refined over many years',
      'Fast editor feedback loop for freelance writers and editors',
    ],
    ourLimitations: [
      'BlogPilot has no live content-score editor that rewrites sentences against SERP terms in real time',
      'BlogPilot does not maintain its own SERP corpus — gap analysis runs on connected provider data and stored evidence',
    ],
    ourStrengths: [
      'Full loop: opportunity → brief → draft → publish → monetize → measure, not just optimize',
      'Affiliate monetization engine with verified revenue attribution (Surfer has no revenue tracking)',
      'AI visibility readiness scoring for AI-answer citations',
      'Autonomous execution with guardrails (Autopilot), not manual editing only',
      `${ALL_TOOLS.length} free tools included; the public toolkit can be used before connecting a paid workspace`,
    ],
    bestForThem: 'Teams whose bottleneck is line-level on-page tuning by human editors.',
    bestForUs: 'Operators who want the engine to find, write, publish, and monetize — then prove revenue.',
    faq: [
      {
        q: 'Can BlogPilot replace Surfer?',
        a: 'If your workflow is “score my draft while I edit,” Surfer remains the specialist. If you want opportunities found, content generated, published, monetized, and measured in one loop, that is what BlogPilot is built for. Many teams use Surfer-style scoring as one step; BlogPilot automates the other ten.',
      },
      {
        q: 'Does BlogPilot score content like Surfer’s Content Score?',
        a: 'BlogPilot scores drafts with a pre-publish quality gate (structure, depth, metadata, links, sources) and post-publish SEO scores — but it does not compute a live SERP-term Content Score. That is a stated limitation.',
      },
      {
        q: 'How is pricing different?',
        a: `BlogPilot plans are Starter $29, Pro $79, Agency $199 with monthly AI credits included and ${ALL_TOOLS.length} free tools. Surfer now uses plan-based Content Editor limits rather than a separate AI-credit add-on; check Surfer’s current plan limits before comparing.`,
      },
    ],
  },
  'blogpilot-vs-semrush': {
    slug: 'blogpilot-vs-semrush',
    competitor: 'Semrush',
    competitorTagline: 'All-in-one SEO suite: keywords, audits, backlinks, tracking.',
    knownFor: [
      'One of the largest third-party keyword and backlink databases in SEO',
      'Position tracking, site audits, and competitive research in one suite',
      'Broad toolkit spanning SEO, PPC, social, and content marketing',
    ],
    theirStrengths: [
      'Backlink intelligence BlogPilot does not attempt to replicate',
      'Enormous historical keyword database independent of your own Search Console',
    ],
    ourLimitations: [
      'BlogPilot has no backlink database and no third-party rank tracker — ranking history comes from your own connected Search Console',
      'BlogPilot covers SEO + content + monetization, not PPC or social analytics',
    ],
    ourStrengths: [
      'Acts on the data: finds opportunities, writes, publishes, and monetizes — Semrush reports, you execute',
      'Verified affiliate revenue attribution per article and campaign',
      'AI visibility readiness for AI-answer citations (outside classic rank tracking)',
      `${ALL_TOOLS.length} free tools with no signup; transparent per-plan pricing from $29`,
    ],
    bestForThem: 'Teams that need third-party keyword/backlink market data at scale.',
    bestForUs: 'Operators who already have (or will connect) Search Console and want execution + revenue proof.',
    faq: [
      {
        q: 'Can BlogPilot replace Semrush?',
        a: 'Not as a market database: if you need third-party backlink and keyword universes, keep Semrush. BlogPilot replaces the execution layer — research to published, monetized, measured content — and uses your own Search Console as ground truth.',
      },
      {
        q: 'Do I still need Search Console with BlogPilot?',
        a: 'Yes — connect it. BlogPilot’s ranking history, decay detection, and recovery workflows are built on your Search Console data, not estimates.',
      },
      {
        q: 'How is pricing different?',
        a: 'BlogPilot plans are Starter $29, Pro $79, Agency $199 with monthly AI credits included. Semrush pricing changes often — check their site for current plans before comparing.',
      },
    ],
  },
  'blogpilot-vs-frase': {
    slug: 'blogpilot-vs-frase',
    competitor: 'Frase',
    competitorTagline: 'AI content briefs and outlines from SERP research.',
    knownFor: [
      'Automated content briefs built from top-ranking pages',
      'Outline builder and AI writing assistance for long-form content',
      'Topic scoring for brief coverage',
    ],
    theirStrengths: [
      'Focused, fast brief-to-draft workflow for content teams',
      'Lower learning curve for teams that only need briefs',
    ],
    ourLimitations: [
      'BlogPilot briefs come from its own gap analysis, not a dedicated SERP-brief corpus product',
      'BlogPilot is a broader platform — teams wanting only a brief generator may find it more than they need',
    ],
    ourStrengths: [
      'Briefs connect to generation, publishing, and measurement — not a dead-end document',
      'Monetization engine inserts reviewed affiliate offers with revenue attribution',
      'Autopilot executes safe improvements continuously, with approvals where required',
      'Client workspaces, white-label reports, and 9 generation languages for agencies',
    ],
    bestForThem: 'Teams whose only gap is faster briefs for human writers.',
    bestForUs: 'Operators who want briefs plus execution, publishing, monetization, and proof.',
    faq: [
      {
        q: 'Can BlogPilot replace Frase?',
        a: 'If briefs are the whole workflow, Frase is the lighter tool. BlogPilot covers briefs as one step of a longer loop: opportunity, brief, draft, publish, monetize, measure, recover.',
      },
      {
        q: 'Does BlogPilot write full articles or just briefs?',
        a: 'Both: briefs from gap analysis and full drafts with a pre-publish quality gate. You approve every word before anything publishes.',
      },
      {
        q: 'How is pricing different?',
        a: `BlogPilot plans are Starter $29, Pro $79, Agency $199 with monthly AI credits included and ${ALL_TOOLS.length} free tools. Check Frase’s site for current pricing before comparing.`,
      },
    ],
  },
  'blogpilot-vs-jasper': {
    slug: 'blogpilot-vs-jasper',
    competitor: 'Jasper',
    competitorTagline: 'AI marketing copilot for brand-voice copy across teams.',
    knownFor: [
      'Brand Voice and tone controls trained on your own style guidelines',
      'Wide template library for ads, emails, social posts, and campaigns',
      'Collaboration workflows built for marketing teams',
    ],
    theirStrengths: [
      'Broad marketing-copy surface beyond SEO articles',
      'Mature brand-voice controls for teams producing high-volume campaign copy',
    ],
    ourLimitations: [
      'BlogPilot is focused on SEO and GEO content workflows — it is not a general-purpose marketing-copy copilot for ads and social posts',
      'Brand-voice support exists but is narrower than Jasper’s full template and campaign library',
    ],
    ourStrengths: [
      'SEO-native loop: keyword research → brief → draft → publish → decay recovery, not just generation',
      'Verified affiliate revenue attribution per article — Jasper has no revenue tracking',
      'AI-search (GEO) citation readiness and tracking for Google AI Overviews, ChatGPT, Perplexity',
      `Autopilot publishing to WordPress plus ${ALL_TOOLS.length} free tools, with plans from $29/mo`,
    ],
    bestForThem: 'Marketing teams producing high-volume campaign copy across many formats with strict brand voice.',
    bestForUs: 'Publishers and SEO teams who need articles that rank, get cited by AI answers, and earn revenue.',
    faq: [
      {
        q: 'Is BlogPilot a Jasper alternative?',
        a: 'For SEO article production, yes: BlogPilot covers research, briefs, drafting, on-page SEO, GEO, publishing, and revenue in one loop. For ads, social posts, and general campaign copy, Jasper’s template breadth remains stronger.',
      },
      {
        q: 'Does BlogPilot support brand voice?',
        a: 'Yes — you can save a brand voice and apply it to generated articles. It is designed for editorial content, not the full ad and social template library Jasper offers.',
      },
      {
        q: 'How is pricing different?',
        a: `BlogPilot plans are Starter $29, Pro $79, Agency $199 with monthly AI credits included and ${ALL_TOOLS.length} free tools. Jasper prices by seat and usage — check their site for current plans before comparing.`,
      },
    ],
  },
};

export const COMPARISON_SLUGS = Object.keys(COMPARISONS);
