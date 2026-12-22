/**
 * AI Content Brief builder.
 *
 * Combines live SERP/competitor intelligence (`serp-intelligence.ts`) with an
 * AI synthesis pass into a single editable brief that powers the Content
 * Pipeline wizard. Also matches the user's existing affiliate campaigns
 * deterministically against the keyword (no fabricated opportunities).
 *
 * The brief is data only — nothing is persisted here. Generation, affiliate
 * insertion, and scheduling all reuse the existing endpoints.
 */

import prisma from '@/lib/prisma';
import { generateText, isGeminiConfigured } from './gemini';
import { buildSerpIntelligence, type SerpIntelligence } from './serp-intelligence';

export interface BriefOutlineItem {
  heading: string;
  subheadings: string[];
}

export interface AffiliateMatch {
  campaignId: string;
  name: string;
  productName: string;
  network: string | null;
  score: number;
  reason: string;
}

export interface ContentBrief {
  keyword: string;
  title: string;
  intent: SerpIntelligence['intent'];
  format: SerpIntelligence['format'];
  audience: string;
  angle: string;
  outline: BriefOutlineItem[];
  /** Topics/entities the top competitors consistently cover — must-have. */
  competitorStrengths: string[];
  /** SERP blind spots + partial coverage — the differentiation layer. */
  contentGaps: string[];
  questions: string[];
  faqs: string[];
  /** BlogPilot original angles so the article beats the average, not copies it. */
  originalOpportunities: string[];
  seoRequirements: string[];
  depthTargetWords: number;
  commercialIntent: boolean;
  affiliateMatches: AffiliateMatch[];
  source: 'ai' | 'deterministic';
  aiError?: string;
}

const STOP_TOKENS = new Set([
  'best', 'top', 'how', 'to', 'the', 'a', 'an', 'for', 'with', 'and', 'or',
  'in', 'on', 'of', 'is', 'are', 'what', 'which', 'vs', 'versus', 'guide',
  'review', 'reviews', 'cheap', 'buy', 'price', 'free', 'online', '2024', '2025', '2026',
]);

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOP_TOKENS.has(t));
}

function titleCase(text: string): string {
  return text.replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Deterministic campaign matching: keyword-token overlap + intent fit. */
async function matchCampaigns(userId: string, keyword: string, commercial: boolean): Promise<AffiliateMatch[]> {
  const campaigns = await prisma.affiliateCampaign.findMany({
    where: { userId, isActive: true },
    select: {
      id: true, name: true, productName: true, network: true, intent: true, targetAudience: true,
    },
    take: 50,
  });

  const kwTokens = new Set(tokens(keyword));
  const matches: AffiliateMatch[] = [];
  for (const c of campaigns) {
    const productTokens = tokens(c.productName);
    const overlap = productTokens.filter((t) => kwTokens.has(t));
    const sameIntent = (c.intent || 'commercial') === 'commercial' && commercial;
    const score = overlap.length * 2 + (sameIntent ? 1 : 0);
    if (score <= 0) continue;
    const reason = overlap.length > 0
      ? `"${c.productName}" matches ${overlap.length} term${overlap.length > 1 ? 's' : ''} in this keyword`
      : 'Commercial intent aligns with this campaign';
    matches.push({
      campaignId: c.id,
      name: c.name,
      productName: c.productName,
      network: c.network,
      score,
      reason,
    });
  }
  return matches.sort((a, b) => b.score - a.score).slice(0, 6);
}

function depthFromSerp(intel: SerpIntelligence): number {
  if (!intel.avgWordCount) return 1200;
  return Math.min(2400, Math.max(600, Math.round(intel.avgWordCount / 100) * 100));
}

function mapIntent(intent: SerpIntelligence['intent']): 'informational' | 'commercial' | 'transactional' {
  if (intent === 'transactional') return 'transactional';
  if (intent === 'commercial') return 'commercial';
  return 'informational';
}

function deterministicBrief(keyword: string, intel: SerpIntelligence): ContentBrief {
  const commercial = mapIntent(intel.intent) !== 'informational';
  const q = intel.questions.slice(0, 5);
  const outline: BriefOutlineItem[] = [
    { heading: `Introduction: why ${keyword} matters in ${new Date().getFullYear()}`, subheadings: [] },
  ];
  if (intel.format === 'comparison' || commercial) {
    outline.push({ heading: 'How to choose: key criteria that actually matter', subheadings: [] });
  }
  for (const question of q.slice(0, 3)) {
    outline.push({ heading: question.replace(/\?+$/, '') , subheadings: [] });
  }
  outline.push({ heading: 'Top picks: our honest recommendations', subheadings: [] });
  if (commercial) {
    outline.push({ heading: 'Comparison table: features, pricing and value', subheadings: [] });
  }
  outline.push({ heading: 'Frequently asked questions', subheadings: q.slice(3) });
  outline.push({ heading: 'Conclusion and next steps', subheadings: [] });

  return {
    keyword,
    title: titleCase(keyword),
    intent: intel.intent,
    format: intel.format,
    audience: commercial ? 'Buyers actively comparing options before a purchase decision' : 'Readers looking for a clear, practical answer to their question',
    angle: intel.uniqueAngles[0]
      ? `Lead with the angle competitors miss: ${intel.uniqueAngles[0]}`
      : 'Answer the query directly and completely, then go one level deeper than the average result.',
    outline,
    competitorStrengths: intel.commonEntities.slice(0, 10),
    contentGaps: [...intel.serpBlindSpots, ...intel.partialEntities].slice(0, 8),
    questions: intel.questions.slice(0, 8),
    faqs: intel.questions.slice(0, 5).map((x) => x.replace(/\?+$/, '') + '?'),
    originalOpportunities: intel.uniqueAngles.slice(0, 5),
    seoRequirements: [
      `Target depth: ~${depthFromSerp(intel)} words (top results average ${intel.avgWordCount || 'unknown'})`,
      `Winning format on this SERP: ${intel.format}`,
      `Use the primary keyword "${keyword}" in the H1, first paragraph, and one H2`,
      ...(intel.commonEntities.slice(0, 5).length ? [`Naturally cover these entities: ${intel.commonEntities.slice(0, 5).join(', ')}`] : []),
      'Answer the core question in the first 100 words',
      'Include a comparison table if reviewing multiple options',
    ],
    depthTargetWords: depthFromSerp(intel),
    commercialIntent: commercial,
    affiliateMatches: [],
    source: 'deterministic',
  };
}

interface AiBriefPart {
  title?: string;
  audience?: string;
  angle?: string;
  outline?: Array<{ heading?: string; subheadings?: string[] }>;
  faqs?: string[];
  originalOpportunities?: string[];
}

/** AI synthesis on top of deterministic SERP data. Never lets AI invent facts. */
async function aiEnhance(userId: string, keyword: string, intel: SerpIntelligence, base: ContentBrief, language?: string): Promise<ContentBrief> {
  const languageRule = language
    ? `Language: write ALL string fields (title, audience, angle, outline headings, subheadings, FAQs, originalOpportunities) in the "${language}" language — natively, not as a literal translation.`
    : `Language: match the keyword's language — write natively, not as a literal translation.`;
  const prompt = `You are a senior SEO content strategist. Build an article brief for the keyword: "${keyword}".

Live SERP data (ground truth — do not contradict or invent beyond it):
- Search intent: ${intel.intent}; winning format: ${intel.format}
- Top results average ${intel.avgWordCount || 'unknown'} words (max ${intel.maxWordCount || 'unknown'})
- Entities covered by most competitors: ${intel.commonEntities.slice(0, 12).join(', ') || 'none detected'}
- Partially covered entities (weakness): ${intel.partialEntities.slice(0, 8).join(', ') || 'none detected'}
- Real questions from the SERP: ${intel.questions.slice(0, 8).join(' | ') || 'none detected'}
- Blind spots NO competitor covers: ${intel.serpBlindSpots.slice(0, 6).join(' | ') || 'none detected'}
- Unique angles: ${intel.uniqueAngles.slice(0, 5).join(' | ') || 'none detected'}

Return ONLY valid JSON:
{
  "title": "Article H1 title (compelling, includes the keyword, max 70 chars)",
  "audience": "One sentence describing the exact target reader",
  "angle": "One sentence on the article's differentiated angle",
  "outline": [{ "heading": "H2 heading", "subheadings": ["H3", "..."] }],
  "faqs": ["Question 1?", "..."],
  "originalOpportunities": ["Section/idea competitors miss that makes this article objectively better", "..."]
}

Rules: 6-9 outline sections; structure must fit the winning format (${intel.format}); FAQs must come from the real SERP questions when available; originalOpportunities must be practical content sections, not fluff. ${languageRule}`;

  try {
    const raw = await generateText(prompt, 2200, {
      operation: 'content_brief_enhancement',
      userId,
      source: 'app',
    });
    const cleaned = raw.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start < 0 || end <= start) throw new Error('No JSON in AI response');
    const parsed = JSON.parse(cleaned.slice(start, end + 1)) as AiBriefPart;

    const outline: BriefOutlineItem[] = Array.isArray(parsed.outline)
      ? parsed.outline
          .filter((o) => o && typeof o.heading === 'string' && o.heading.trim())
          .slice(0, 10)
          .map((o) => ({
            heading: o.heading!.trim().slice(0, 160),
            subheadings: Array.isArray(o.subheadings)
              ? o.subheadings.filter((s) => typeof s === 'string' && s.trim()).slice(0, 6).map((s) => s.trim().slice(0, 160))
              : [],
          }))
      : base.outline;

    return {
      ...base,
      title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim().slice(0, 160) : base.title,
      audience: typeof parsed.audience === 'string' && parsed.audience.trim() ? parsed.audience.trim().slice(0, 300) : base.audience,
      angle: typeof parsed.angle === 'string' && parsed.angle.trim() ? parsed.angle.trim().slice(0, 300) : base.angle,
      outline: outline.length >= 4 ? outline : base.outline,
      faqs: Array.isArray(parsed.faqs)
        ? parsed.faqs.filter((f) => typeof f === 'string' && f.trim()).slice(0, 6).map((f) => f.trim())
        : base.faqs,
      originalOpportunities: Array.isArray(parsed.originalOpportunities)
        ? parsed.originalOpportunities.filter((o) => typeof o === 'string' && o.trim()).slice(0, 6).map((o) => o.trim())
        : base.originalOpportunities,
      source: 'ai',
    };
  } catch (err) {
    return {
      ...base,
      source: 'deterministic',
      aiError: err instanceof Error ? err.message : 'AI enhancement unavailable',
    };
  }
}

/**
 * Build the full brief. SERP failure propagates (honest error), AI failure
 * degrades to the deterministic brief.
 */
/** Google SERP locale per brief language — keeps research aligned with the target language. */
const SERP_LOCALE_BY_LANGUAGE: Record<string, { gl: string; hl: string }> = {
  en: { gl: 'us', hl: 'en' },
  ar: { gl: 'sa', hl: 'ar' },
  es: { gl: 'es', hl: 'es' },
  fr: { gl: 'fr', hl: 'fr' },
  de: { gl: 'de', hl: 'de' },
  zh: { gl: 'cn', hl: 'zh' },
  ja: { gl: 'jp', hl: 'ja' },
  pt: { gl: 'br', hl: 'pt' },
  ru: { gl: 'ru', hl: 'ru' },
};

export async function buildContentBrief(userId: string, keyword: string, language?: string): Promise<ContentBrief> {
  const locale = language ? SERP_LOCALE_BY_LANGUAGE[language.split('-')[0].toLowerCase()] : undefined;
  const intel = await buildSerpIntelligence(keyword, { locale, userId });
  const base = deterministicBrief(keyword, intel);
  const brief = isGeminiConfigured() ? await aiEnhance(userId, keyword, intel, base, language) : base;
  brief.affiliateMatches = await matchCampaigns(userId, keyword, brief.commercialIntent);
  brief.competitorStrengths = intel.commonEntities.slice(0, 10);
  brief.contentGaps = [...intel.serpBlindSpots, ...intel.partialEntities].slice(0, 8);
  brief.questions = intel.questions.slice(0, 8);
  return brief;
}
