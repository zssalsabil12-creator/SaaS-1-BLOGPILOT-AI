export type SchemaKind = 'Organization' | 'Person' | 'WebSite' | 'WebPage' | 'Article';

export interface SchemaMarkupInput {
  kind: SchemaKind;
  name: string;
  url?: string;
  id?: string;
  description?: string;
  image?: string;
  logo?: string;
  sameAs?: string[];
  inLanguage?: string;
  authorName?: string;
  publisherName?: string;
  datePublished?: string;
  dateModified?: string;
}

export interface AnswerOptimizerIssue {
  severity: 'high' | 'medium' | 'low';
  title: string;
  detail: string;
  fix: string;
}

export interface AnswerOptimizerResult {
  score: number;
  wordCount: number;
  sentenceCount: number;
  headingCount: number;
  listCount: number;
  citationSignals: number;
  questionCount: number;
  directAnswerSignal: boolean;
  issues: AnswerOptimizerIssue[];
  recommendedStructure: string[];
  answerBlockTemplate: string;
}

const SENTENCE_RE = /[^.!?]+[.!?]+(?=\s|$)/g;
const URL_RE = /https?:\/\/[^\s)\]]+/gi;

function nonEmpty(value?: string | null): string | undefined {
  const clean = value?.trim();
  return clean ? clean : undefined;
}

function addProperty(target: Record<string, unknown>, key: string, value?: string) {
  const clean = nonEmpty(value);
  if (clean) target[key] = clean;
}

function validHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

function addUrlProperty(target: Record<string, unknown>, key: string, value?: string) {
  const clean = nonEmpty(value);
  if (clean && validHttpUrl(clean)) target[key] = clean;
}

function validIsoDate(value?: string): boolean {
  const clean = nonEmpty(value);
  return !!clean && /^\d{4}-\d{2}-\d{2}$/.test(clean) && !Number.isNaN(Date.parse(clean + 'T00:00:00Z'));
}

export function buildSchemaMarkup(input: SchemaMarkupInput): Record<string, unknown> {
  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': input.kind,
  };

  addProperty(schema, 'name', input.name);
  addUrlProperty(schema, 'url', input.url);
  addUrlProperty(schema, '@id', input.id);
  addProperty(schema, 'description', input.description);

  if (input.kind === 'Organization' || input.kind === 'Person' || input.kind === 'WebPage' || input.kind === 'Article') {
    addUrlProperty(schema, 'image', input.image);
  }
  if (input.kind === 'Organization') {
    addUrlProperty(schema, 'logo', input.logo);
  }
  if (input.kind === 'WebSite' || input.kind === 'WebPage' || input.kind === 'Article') {
    addProperty(schema, 'inLanguage', input.inLanguage);
  }

  const sameAs = (input.sameAs ?? [])
    .map((value) => value.trim())
    .filter((value) => validHttpUrl(value));
  if (sameAs.length) schema.sameAs = Array.from(new Set(sameAs));

  if (input.kind === 'Article') {
    const authorName = nonEmpty(input.authorName);
    const publisherName = nonEmpty(input.publisherName);
    if (authorName) schema.author = { '@type': 'Person', name: authorName };
    if (publisherName) schema.publisher = { '@type': 'Organization', name: publisherName };
    addProperty(schema, 'headline', input.name);
    if (validIsoDate(input.datePublished)) addProperty(schema, 'datePublished', input.datePublished);
    if (validIsoDate(input.dateModified)) addProperty(schema, 'dateModified', input.dateModified);
    if (validHttpUrl(input.url || '')) schema.mainEntityOfPage = { '@type': 'WebPage', '@id': input.url };
  }

  return schema;
}

export function analyzeAnswerReadiness(text: string): AnswerOptimizerResult {
  const normalized = text.replace(/\r/g, '').trim();
  const words = normalized ? normalized.split(/\s+/).filter(Boolean) : [];
  const sentences = normalized.match(SENTENCE_RE) ?? [];
  const headings = normalized.split('\n').filter((line) => /^\s{0,3}(#{1,6}\s+|[A-Z][^\n]{1,90}:\s*$)/.test(line)).length;
  const lists = normalized.split('\n').filter((line) => /^\s*(?:[-*+]\s+|\d+[.)]\s+)/.test(line)).length;
  const urls = normalized.match(URL_RE)?.length ?? 0;
  const citations = urls
    + (normalized.match(/\[[0-9]{1,3}\]/g)?.length ?? 0)
    + (normalized.match(/\b(?:sources?|references?|according to|data from)\b/gi)?.length ?? 0);
  const questions = normalized.match(/[^.!?\n]{3,}\?/g)?.length ?? 0;
  const blocks = normalized
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean);
  const answerBlock = blocks
    .map((block) => block.replace(/^(?:#{1,6}\s+[^\n]*\n)+/, '').trim())
    .find((block) => block && !(block.includes('?') && block.split(/[.!?]/).filter(Boolean).length <= 1)) ?? '';
  const firstWords = answerBlock.split(/\s+/).filter(Boolean);
  const directAnswerSignal =
    firstWords.length >= 12 &&
    firstWords.length <= 90 &&
    (/\b(?:is|are|means|refers to|helps|allows|provides|defined as|works by|the answer|in short)\b/i.test(answerBlock)
      || /^\s*[^\n?]{2,100}\s*[:—-]\s*/.test(answerBlock));

  const issues: AnswerOptimizerIssue[] = [];
  if (words.length < 300) {
    issues.push({
      severity: 'medium',
      title: 'Thin answer context',
      detail: 'The supplied content is short, so an answer engine has less context to extract and verify',
      fix: 'Add the essential definition, context, examples, and evidence rather than padding the page with repetition.',
    });
  }
  if (!directAnswerSignal) {
    issues.push({
      severity: 'high',
      title: 'Direct answer is weak',
      detail: 'The opening does not expose a clear answer/definition signal',
      fix: 'Open with a concise answer of roughly 40–70 words before the deeper explanation.',
    });
  }
  if (headings === 0) {
    issues.push({
      severity: 'medium',
      title: 'No explicit section structure',
      detail: 'There are no obvious heading markers in the supplied text',
      fix: 'Break the answer into descriptive sections that map to the reader’s likely follow-up questions.',
    });
  }
  if (lists === 0) {
    issues.push({
      severity: 'low',
      title: 'Few scannable lists',
      detail: 'The text does not contain recognizable bullet or numbered lists',
      fix: 'Use lists for steps, criteria, comparisons, or key takeaways where they improve clarity.',
    });
  }
  if (citations === 0) {
    issues.push({
      severity: 'high',
      title: 'No citation signals',
      detail: 'No URLs, numbered references, or explicit source markers were detected',
      fix: 'Link important factual claims to authoritative primary or high-quality secondary sources.',
    });
  }
  if (sentences.length > 12 && sentences.length > words.length / 18) {
    issues.push({
      severity: 'low',
      title: 'Dense sentence pattern',
      detail: 'The text contains many relatively long sentences',
      fix: 'Split long sentences and put the key fact first in each paragraph.',
    });
  }

  let score = 0;
  if (words.length >= 300) score += 15;
  else if (words.length >= 150) score += 10;
  else if (words.length >= 80) score += 6;

  if (directAnswerSignal) score += 25;
  if (headings >= 2) score += 15;
  else if (headings === 1) score += 8;
  if (lists >= 2) score += 10;
  else if (lists === 1) score += 5;
  if (questions >= 1) score += 5;
  if (citations >= 2) score += 15;
  else if (citations === 1) score += 8;
  if (sentences.length > 0 && sentences.length <= Math.max(3, words.length / 12)) score += 15;
  score = Math.max(0, Math.min(100, score));

  const recommendedStructure = [
    'Direct answer / definition',
    'Key facts or criteria',
    'Step-by-step explanation',
    'Evidence and source links',
    'Common questions or edge cases',
    'Concise takeaway',
  ];

  const topic = firstWords.slice(0, 12).join(' ') || 'the topic';
  const answerBlockTemplate = [
    'Direct answer:',
    topic + ' — replace this line with a precise 40–70 word answer that resolves the main question immediately.',
    '',
    'Why it matters:',
    '• Key fact 1',
    '• Key fact 2',
    '• Key fact 3',
    '',
    'Evidence:',
    '• Add a source link for each important factual claim.',
  ].join('\n');

  return {
    score,
    wordCount: words.length,
    sentenceCount: sentences.length,
    headingCount: headings,
    listCount: lists,
    citationSignals: citations,
    questionCount: questions,
    directAnswerSignal,
    issues,
    recommendedStructure,
    answerBlockTemplate,
  };
}
