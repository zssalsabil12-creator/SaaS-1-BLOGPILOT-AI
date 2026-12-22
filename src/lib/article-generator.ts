import { generateTextChecked } from '@/lib/gemini';

/**
 * Section-based (chunked) article generation.
 *
 * Long articles are produced one H2 section at a time instead of relying on a
 * single huge completion. This keeps every individual model call well inside
 * reliable output limits, so finished articles are never silently truncated:
 * each section call reports truncation independently and the caller receives
 * an explicit `truncated` flag if any section could not be completed even
 * after budget escalation.
 *
 * Credit accounting: the API route reserves 1 credit BEFORE the first model
 * call and refunds it only if generation throws, so multi-pass generation
 * still costs exactly one credit per article.
 */

const MAX_SECTIONS = 12;
const OUTLINE_TOKENS = 1200;
const SECTION_TOKENS = 1600;

export interface GeneratedArticle {
  title: string;
  markdown: string;
  sections: string[];
  truncated: boolean;
  model?: string;
}

export type ArticleIntent = 'informational' | 'commercial' | 'transactional';
export type ArticleTone = 'professional' | 'casual' | 'persuasive' | 'technical' | 'conversational';
export type ArticleLength = 'short' | 'medium' | 'long';

export const LENGTH_WORD_TARGETS: Record<ArticleLength, number> = {
  short: 600,
  medium: 1300,
  long: 2200,
};

export interface BrandVoice {
  name?: string;
  description?: string;
  audience?: string;
  dos?: string[];
  donts?: string[];
  bannedWords?: string[];
}

export interface GenerateArticleParams {
  query: string;
  title: string;
  userId: string;
  usageSource?: 'app' | 'background';
  instructions?: string;
  language?: string;
  intent?: ArticleIntent;
  tone?: ArticleTone;
  length?: ArticleLength;
  brandVoice?: BrandVoice | null;
  analysis?: {
    searchIntent?: string;
    competitionLevel?: string;
    opportunityScore?: number | string;
    missingSubtopics?: string[];
    faqOpportunities?: string[];
    aiRecommendations?: { recommended_h2?: string[] };
  } | null;
}

const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  ar: 'Arabic (العربية)',
  es: 'Spanish (Español)',
  fr: 'French (Français)',
  de: 'German (Deutsch)',
  zh: 'Chinese (中文)',
  ja: 'Japanese (日本語)',
  pt: 'Portuguese (Português)',
  ru: 'Russian (Русский)',
};

const INTENT_GUIDANCE: Record<string, string> = {
  informational: 'Focus on answering questions thoroughly and building trust; use an educational, helpful tone.',
  commercial: 'Balance helpful information with product/service consideration; include comparisons and decision guidance.',
  transactional: 'Be direct and action-oriented; emphasize how to buy/do, with clear next steps and CTA.',
};

interface OutlineSection {
  heading: string;
  brief: string;
}

function buildStyleContext(params: GenerateArticleParams): string[] {
  const lines: string[] = [];

  const langName = params.language ? LANGUAGE_NAMES[params.language] || params.language : 'English';
  lines.push(
    `- Language: ${langName}. Write the entire article natively in this language — natural phrasing, native idioms and grammar, correct regional conventions (e.g. pt-BR for Portuguese, es-ES neutral for Spanish). Do NOT translate literally from English; do not leave English fragments in headings, lists, or FAQs. Keyword usage must read naturally in ${langName}.`,
  );

  if (params.intent) {
    lines.push(`- Search intent: ${params.intent}`);
    if (INTENT_GUIDANCE[params.intent]) lines.push(`- Intent guidance: ${INTENT_GUIDANCE[params.intent]}`);
  }
  if (params.tone) lines.push(`- Writing tone: ${params.tone}`);
  if (params.length) {
    const target = LENGTH_WORD_TARGETS[params.length];
    lines.push(`- Target length: ~${target} words (${params.length})`);
  }

  const bv = params.brandVoice;
  if (bv) {
    const bits: string[] = [];
    if (bv.name) bits.push(`voice name: ${bv.name}`);
    if (bv.description) bits.push(`style: ${bv.description}`);
    if (bv.audience) bits.push(`audience: ${bv.audience}`);
    if (Array.isArray(bv.dos) && bv.dos.length) bits.push(`do: ${bv.dos.slice(0, 5).join('; ')}`);
    if (Array.isArray(bv.donts) && bv.donts.length) bits.push(`avoid: ${bv.donts.slice(0, 5).join('; ')}`);
    if (Array.isArray(bv.bannedWords) && bv.bannedWords.length) bits.push(`banned words (never use): ${bv.bannedWords.join(', ')}`);
    if (bits.length) lines.push(`- Brand voice: ${bits.join(' | ')}`);
  }

  return lines;
}

function buildAnalysisContext(analysis: GenerateArticleParams['analysis']): string[] {
  const lines: string[] = [];
  if (!analysis) return lines;

  lines.push(`- Competition strength: ${analysis.competitionLevel || 'medium'}`);
  lines.push(`- Opportunity score: ${analysis.opportunityScore ?? 'unknown'}/100`);

  if (Array.isArray(analysis.missingSubtopics) && analysis.missingSubtopics.length > 0) {
    lines.push(`- Missing subtopics to cover: ${analysis.missingSubtopics.slice(0, 6).join(', ')}`);
  }
  if (Array.isArray(analysis.faqOpportunities) && analysis.faqOpportunities.length > 0) {
    lines.push(`- FAQ ideas: ${analysis.faqOpportunities.slice(0, 5).join(' | ')}`);
  }
  if (analysis.aiRecommendations?.recommended_h2?.length) {
    lines.push(`- Recommended sections: ${analysis.aiRecommendations.recommended_h2.join(' | ')}`);
  }
  return lines;
}

function fallbackOutline(params: GenerateArticleParams): OutlineSection[] {
  const sections: OutlineSection[] = [
    { heading: 'Introduction', brief: 'Hook the reader, establish why this topic matters, preview what the article covers.' },
  ];
  const recommended = params.analysis?.aiRecommendations?.recommended_h2 || [];
  const missing = params.analysis?.missingSubtopics || [];
  const pool = [...recommended, ...missing].slice(0, MAX_SECTIONS - 3);
  for (const h of pool) sections.push({ heading: h, brief: 'Cover this subtopic thoroughly with actionable detail.' });
  if (sections.length < 4) {
    sections.push({ heading: `How ${params.query} Works`, brief: 'Explain the mechanics step by step.' });
    sections.push({ heading: 'Best Practices and Tips', brief: 'Concrete, practical recommendations.' });
  }
  sections.push({ heading: 'Frequently Asked Questions', brief: 'Answer 4-6 common questions in Q&A form.' });
  sections.push({ heading: 'Conclusion', brief: 'Summarize key takeaways and give a clear next step.' });
  return sections.slice(0, MAX_SECTIONS);
}

async function generateOutline(params: GenerateArticleParams): Promise<OutlineSection[]> {
  const styleLines = buildStyleContext(params);
  const analysisLines = buildAnalysisContext(params.analysis);
  const sectionCount = params.length === 'long' ? '10 to 12' : params.length === 'short' ? '5 to 7' : '8 to 10';
  const prompt = [
    `You are an SEO content strategist. Topic/query: "${params.query}".`,
    `Article title: "${params.title}".`,
    styleLines.length ? 'Style & requirements:\n' + styleLines.join('\n') : '',
    analysisLines.length ? 'Analysis insights:\n' + analysisLines.join('\n') : '',
    params.instructions ? `Writer instructions: ${params.instructions}` : '',
    `Design an outline of ${sectionCount} H2 sections for a comprehensive article.`,
    'Return ONLY valid JSON, no markdown fences, matching exactly:',
    '{"sections":[{"heading":"H2 heading text","brief":"1-2 sentence content brief for this section"}]}',
  ].filter(Boolean).join('\n\n');

  try {
    const { text } = await generateTextChecked(prompt, OUTLINE_TOKENS, {
      operation: 'article_generation_outline',
      userId: params.userId,
      source: params.usageSource || 'app',
    });
    const cleaned = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
    const parsed = JSON.parse(cleaned);
    const list = Array.isArray(parsed?.sections) ? parsed.sections : null;
    if (!list || list.length === 0) return fallbackOutline(params);
    return list
      .filter((s: any) => s && typeof s.heading === 'string' && s.heading.trim())
      .slice(0, MAX_SECTIONS)
      .map((s: any) => ({ heading: String(s.heading).trim(), brief: String(s.brief || '').trim() }));
  } catch {
    return fallbackOutline(params);
  }
}

function buildSectionPrompt(
  params: GenerateArticleParams,
  outline: OutlineSection[],
  index: number,
  previousTail: string,
): string {
  const sectionList = outline.map((s, i) => `${i + 1}. ${s.heading}`).join('\n');
  const current = outline[index];
  const styleLines = buildStyleContext(params);
  const perSectionTarget = params.length === 'short' ? 120 : params.length === 'long' ? 220 : 160;
  const lines = [
    `You are an SEO content expert writing ONE section of a larger article.`,
    `Article title: "${params.title}". Overall query/topic: "${params.query}".`,
    '',
    `Full outline (for context — do NOT write other sections):`,
    sectionList,
    '',
  ];
  if (styleLines.length) {
    lines.push('Style & requirements (apply to this section too):', ...styleLines, '');
  }
  lines.push(
    `Write ONLY section ${index + 1}: "${current.heading}".`,
    `Section brief: ${current.brief || 'Cover the subtopic thoroughly.'}`,
    'Requirements:',
    `- Start with the H2 heading "## ${current.heading}".`,
    `- Write roughly ${perSectionTarget}-${perSectionTarget + 80} words of high-quality prose. Use short paragraphs; bullet lists where genuinely helpful.`,
    '- Do not include the article title (H1). Do not write any other section.',
    '- No meta commentary about the writing process.',
  );
  if (params.instructions) lines.push(`Writer instructions: ${params.instructions}`);
  if (previousTail) {
    lines.push('', `The previous section ended with: "...${previousTail}"`, 'Begin this section naturally, without repeating that content.');
  }
  return lines.join('\n');
}

export async function generateArticleChunked(params: GenerateArticleParams): Promise<GeneratedArticle> {
  const outline = await generateOutline(params);

  const sections: string[] = [];
  let truncated = false;
  let previousTail = '';
  let lastModel: string | undefined;

  for (let i = 0; i < outline.length; i++) {
    const prompt = buildSectionPrompt(params, outline, i, previousTail);
    const out = await generateTextChecked(prompt, SECTION_TOKENS, {
      operation: 'article_generation_section',
      userId: params.userId,
      source: params.usageSource || 'app',
    });
    lastModel = out.model;
    let body = out.text.trim();

    if (out.truncated) {
      // Escalation already ran inside gemini.ts; if we are STILL truncated the
      // safest move is to close the section cleanly rather than ship a cut
      // mid-sentence. Mark the article so the UI can surface it.
      truncated = true;
      const lastParagraphBreak = Math.max(body.lastIndexOf('\n\n'), body.lastIndexOf('. '));
      if (lastParagraphBreak > 200) {
        body = body.slice(0, lastParagraphBreak + 1).trim();
      }
    }

    sections.push(body);
    const tailWords = body.split(/\s+/).slice(-40).join(' ');
    previousTail = tailWords.slice(-300);
  }

  const markdown = [`# ${params.title}`, '', sections.join('\n\n')].join('\n').trim();
  return { title: params.title, markdown, sections, truncated, model: lastModel };
}
