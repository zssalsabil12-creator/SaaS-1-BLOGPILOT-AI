/**
 * AI visibility readiness engine (Phase 8). Deterministic, weighted,
 * transparent. Trust level of everything here: READINESS_SIGNAL — these
 * structural proxies describe how understandable and citable content looks,
 * never whether any AI system actually cites it.
 *
 * Factors (weights sum to 100):
 *  Answerability 15 · Evidence 15 · Structure 15 · Freshness 10 ·
 *  Entity clarity 10 · Topic coverage 10 · Originality signals 10 ·
 *  Citation readiness 15
 */

import { freshnessOf, READINESS_LIMITATION, type TrustLevel } from './trust';

export interface ReadinessFactor {
  name: string;
  /** 0–100. */
  value: number;
  max: number;
  evidence: string[];
}

export interface ReadinessAssessment {
  score: number;
  confidence: 'high' | 'medium' | 'low';
  factors: ReadinessFactor[];
  limitations: string[];
  trustLevel: TrustLevel;
  citationCandidates: string[];
}

export interface ReadinessInput {
  title: string;
  content: string;
  excerpt: string | null;
  updatedAt: Date | null;
  targetKeyword: string | null;
  /** Bare host of the user's site, to exclude self-links from references. */
  siteHost?: string | null;
}

export interface EvidenceSignal {
  signal: string;
  status: 'pass' | 'attention' | 'fail';
  detail: string;
}

const WORD_RE = /\S+/g;

function words(text: string): number {
  return (text.match(WORD_RE) || []).length;
}

function headings(content: string): { h2: string[]; h3: string[] } {
  const h2: string[] = [];
  const h3: string[] = [];
  for (const line of content.split('\n')) {
    const m2 = line.match(/^##\s+(.*)$/);
    if (m2 && m2[1].trim()) h2.push(m2[1].trim().slice(0, 140));
    const m3 = line.match(/^###\s+(.*)$/);
    if (m3 && m3[1].trim()) h3.push(m3[1].trim().slice(0, 140));
  }
  return { h2: h2.slice(0, 20), h3: h3.slice(0, 20) };
}

/** External (non-self, non-affiliate-hop) reference URLs in the content. */
export function externalReferences(content: string, siteHost?: string | null): string[] {
  const urls = new Set<string>();
  const mdLink = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
  let m: RegExpExecArray | null;
  while ((m = mdLink.exec(content)) !== null) urls.add(m[2]);
  const rawAnchor = /<a[^>]+href="(https?:\/\/[^"]+)"/gi;
  while ((m = rawAnchor.exec(content)) !== null) urls.add(m[1]);
  const site = (siteHost || '').toLowerCase().replace(/^www\./, '');
  const out: string[] = [];
  for (const u of urls) {
    try {
      const host = new URL(u).hostname.toLowerCase().replace(/^www\./, '');
      if (u.includes('/api/aff/')) continue; // affiliate hop, not a source
      if (site && (host === site || host.endsWith(`.${site}`))) continue;
      out.push(u);
    } catch {
      continue;
    }
  }
  return [...new Set(out)].slice(0, 30);
}

/**
 * Evidence quality (§9 signals): source clarity/specificity/verifiability
 * (from reference presence + placement), originality markers, freshness,
 * context (depth). Presence-only — authority of a domain is never inferred.
 */
export function assessEvidenceQuality(
  content: string,
  refs: string[],
  updatedAt: Date | null,
  now: number = Date.now(),
): EvidenceSignal[] {
  const wc = words(content);
  const ageDays = updatedAt && !Number.isNaN(updatedAt.getTime())
    ? Math.floor((now - updatedAt.getTime()) / 86_400_000)
    : null;
  return [
    {
      signal: 'Source clarity',
      status: refs.length > 0 ? 'pass' : 'fail',
      detail: refs.length > 0
        ? `${refs.length} external reference${refs.length > 1 ? 's' : ''} attributable to a source.`
        : 'No external references — claims cannot be traced to a source.',
    },
    {
      signal: 'Specificity',
      status: /\d+\s*%|\$\s?\d[\d,]*|20[12]\d/.test(content) ? 'pass' : 'attention',
      detail: 'Precise figures (percentages, amounts, years) make passages quotable; vague claims are not',
    },
    {
      signal: 'Verifiability',
      status: refs.length >= 2 ? 'pass' : refs.length === 1 ? 'attention' : 'fail',
      detail: refs.length >= 2 ? 'Multiple references let readers verify key claims.' : 'Add primary sources readers can verify.',
    },
    {
      signal: 'Originality',
      status: /\b(we|our) (tested|measured|surveyed|compared|analyzed|benchmarked|reviewed)\b/i.test(content) || /\|.+\|/.test(content) ? 'pass' : 'attention',
      detail: 'Original testing, data, tables, or comparisons give AI systems a reason to cite this page over others',
    },
    {
      signal: 'Freshness',
      status: ageDays === null ? 'attention' : ageDays < 180 ? 'pass' : 'fail',
      detail: ageDays === null ? 'Update date unknown.' : ageDays < 180 ? `Updated ${ageDays} days ago.` : `Untouched for ${ageDays} days — re-verify facts.`,
    },
    {
      signal: 'Context',
      status: wc >= 800 ? 'pass' : wc >= 300 ? 'attention' : 'fail',
      detail: wc >= 800 ? `${wc.toLocaleString()} words give claims context.` : 'Thin pages leave claims unexplained.',
    },
  ];
}

/** Concise, fact-focused, self-contained passages (extraction only). */
export function detectCitationPassages(content: string, max = 3): string[] {
  const out: string[] = [];
  const paras = content.split(/\n{2,}/).map((p) => p.replace(/^#+\s+/, '').trim()).filter((p) => p.length >= 40 && p.length <= 400);
  for (const p of paras) {
    if (/\b(is defined as|refers to|means that|is a (?!bad|good)[a-z ]{3,40} that)\b/i.test(p) || /^\*\*[^*]{4,60}\*\*:?\s+\S/.test(p)) {
      const flat = p.replace(/\s+/g, ' ').slice(0, 280);
      if (!out.includes(flat)) out.push(flat);
    }
    if (out.length >= max) break;
  }
  return out;
}

export function assessReadiness(input: ReadinessInput, now: number = Date.now()): ReadinessAssessment {
  const content = input.content ?? '';
  const wc = words(content);
  const { h2, h3 } = headings(content);
  const refs = externalReferences(content, input.siteHost);
  const first800 = content.slice(0, 800);
  const kw = (input.targetKeyword || '').trim().toLowerCase();

  const hasDefinition = /\b(is defined as|refers to|means that)\b/i.test(first800) || first800.length > 200;
  const questionHeadings = [...h2, ...h3].filter((h) => /^(what|why|how|when|can|does|is|are|should)\b/i.test(h)).length;
  const answerability = Math.min(100, (hasDefinition ? 55 : 20) + Math.min(45, questionHeadings * 15));

  const evidenceScore = Math.min(100, refs.length * 30 + (/(\d+\s*%|\$\s?\d[\d,]*)/.test(content) ? 25 : 0));

  const structureScore = Math.min(
    100,
    (h2.length > 0 ? 35 : 0) + Math.min(25, h2.length * 5) + (/^#{2,3} /m.test(content) && (content.match(/^#{2,3} /gm) || []).length >= 3 ? 20 : 0) +
      (/^([-*]|\d+\.)\s+/m.test(content) ? 10 : 0) + (/\|.+\|/.test(content) ? 10 : 0),
  );

  const ageDays = input.updatedAt && !Number.isNaN(input.updatedAt.getTime())
    ? Math.floor((now - input.updatedAt.getTime()) / 86_400_000)
    : null;
  const freshness = ageDays === null ? 40 : ageDays < 90 ? 100 : ageDays < 180 ? 70 : ageDays < 365 ? 40 : 15;

  const titleLower = input.title.toLowerCase();
  const entityScore = !kw
    ? 50
    : Math.min(
        100,
        (titleLower.includes(kw) ? 40 : 0) +
          (first800.toLowerCase().includes(kw) ? 35 : 0) +
          (h2.some((h) => h.toLowerCase().includes(kw)) ? 25 : 0),
      );

  const coverage = wc >= 1500 ? 100 : wc >= 800 ? 75 : wc >= 400 ? 50 : wc >= 150 ? 30 : 10;

  const originalMarkers = [
    /\b(we|our) (tested|measured|surveyed|compared|analyzed|benchmarked|reviewed)\b/i.test(content),
    /\|.+\|/.test(content),
    (content.match(/20[12]\d/g) || []).length >= 2,
    COMPARISON_HEAD.test(content),
  ].filter(Boolean).length;
  const originality = Math.min(100, originalMarkers * 30);

  const hasFaq = /faq|frequently asked/i.test(content);
  const citationCandidates = detectCitationPassages(content);
  const citationReadiness = Math.min(
    100,
    (hasFaq ? 30 : 0) +
      (citationCandidates.length > 0 ? 30 : 0) +
      (input.excerpt && input.excerpt.trim().length >= 40 ? 20 : 0) +
      (refs.length > 0 ? 20 : 0),
  );

  const factors: ReadinessFactor[] = [
    { name: 'Answerability', value: answerability, max: 15, evidence: [hasDefinition ? 'Definition-like opening present.' : 'No clear definition in the opening.', `${questionHeadings} question-style heading(s).`] },
    { name: 'Evidence', value: Math.round((evidenceScore / 100) * 15), max: 15, evidence: [`${refs.length} external reference(s).`] },
    { name: 'Structure', value: Math.round((structureScore / 100) * 15), max: 15, evidence: [`${h2.length} H2 / ${h3.length} H3 section(s).`] },
    { name: 'Freshness', value: Math.round((freshness / 100) * 10), max: 10, evidence: [ageDays === null ? 'Update date unknown.' : `Updated ${ageDays} days ago.`] },
    { name: 'Entity clarity', value: Math.round((entityScore / 100) * 10), max: 10, evidence: [kw ? `Keyword “${kw}” placement checked in title, opening, headings.` : 'No target keyword set.'] },
    { name: 'Topic coverage', value: Math.round((coverage / 100) * 10), max: 10, evidence: [`~${wc.toLocaleString()} words.`] },
    { name: 'Originality signals', value: Math.round((originality / 100) * 10), max: 10, evidence: [`${originalMarkers} originality marker(s) detected.`] },
    { name: 'Citation readiness', value: Math.round((citationReadiness / 100) * 15), max: 15, evidence: [`${hasFaq ? 'FAQ present.' : 'No FAQ block.'} ${citationCandidates.length} citation candidate passage(s).`] },
  ];
  const score = factors.reduce((s, f) => s + f.value, 0);
  const confidence = content.length >= 1500 ? 'high' : content.length >= 400 ? 'medium' : 'low';

  return {
    score,
    confidence,
    factors,
    limitations: [READINESS_LIMITATION],
    trustLevel: 'READINESS_SIGNAL',
    citationCandidates,
  };
}

const COMPARISON_HEAD = /^#{2,3}\s+.*\b(vs\.?|versus|comparison|compared?|alternative)\b/im;
