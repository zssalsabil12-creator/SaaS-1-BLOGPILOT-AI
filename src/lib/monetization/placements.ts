/**
 * Smart Affiliate Placement — deterministic section analysis (Phase 5).
 *
 * Parses markdown headings to find decision sections (comparison, verdict,
 * review, pricing, FAQ, conclusion), proposes typed placements with anchors
 * and rationale, and guards density contextually (per-section, not naive
 * per-word counts). AI may word rationales; it never picks positions.
 */

export type PlacementKind =
  | 'introduction'
  | 'early-section'
  | 'comparison-section'
  | 'product-section'
  | 'conclusion'
  | 'cta';

export interface Section {
  index: number; // paragraph index where the heading sits
  level: number; // 2 | 3
  title: string;
  kind: 'comparison' | 'review' | 'verdict' | 'pricing' | 'faq' | 'conclusion' | 'general';
}

export interface PlacementSuggestion {
  kind: PlacementKind;
  /** Paragraph index to insert after (0-based, -1 = prepend). */
  afterParagraph: number;
  anchorText: string;
  rationale: string;
  confidence: 'high' | 'medium';
}

export interface DensityReport {
  totalAffiliateLinks: number;
  perOfferCounts: Array<{ key: string; count: number }>;
  crowdedParagraphs: number[]; // paragraph indexes with >1 affiliate link
  flags: string[];
}

const TRACKED_RE = /\/api\/aff\/[A-Za-z0-9_-]+/g;
const MD_LINK_RE = /\[[^\]]+\]\(([^)\s]+)\)/g;

function classifyHeading(title: string): Section['kind'] {
  const t = title.toLowerCase();
  if (/\b(vs|versus|compar\w*|alternative|top \d|best \d|head-?to-?head)/.test(t)) return 'comparison';
  if (/\bverdict|conclusion|final|bottom line|takeaway\b/.test(t)) return 'verdict';
  if (/\breview|tested|hands-?on\b/.test(t)) return 'review';
  if (/\bpric|plan|cost|deal|discount|coupon\b/.test(t)) return 'pricing';
  if (/\bfaq|question\b/.test(t)) return 'faq';
  if (t.length < 4) return 'general';
  return 'general';
}

/** Split markdown into paragraphs; headings become their own units. */
export function splitParagraphs(content: string): string[] {
  return (content || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

export function parseSections(content: string): Section[] {
  const paras = splitParagraphs(content);
  const sections: Section[] = [];
  paras.forEach((p, i) => {
    const m = p.match(/^(#{2,3})\s+(.*)$/);
    if (!m) return;
    const title = m[2].replace(/\*\*/g, '').trim();
    sections.push({ index: i, level: m[1].length, title, kind: classifyHeading(title) });
  });
  return sections;
}

/** Count affiliate references (tracked URLs + affiliate markdown links). */
export function affiliateLinkCount(content: string): number {
  const tracked = new Set<string>();
  let m: RegExpExecArray | null;
  TRACKED_RE.lastIndex = 0;
  while ((m = TRACKED_RE.exec(content || '')) !== null) tracked.add(m[0]);
  // Markdown links whose URL looks like a tracked hop or carries affiliate markers.
  MD_LINK_RE.lastIndex = 0;
  let extra = 0;
  while ((m = MD_LINK_RE.exec(content || '')) !== null) {
    const url = m[1];
    if (url.includes('/api/aff/')) continue; // already counted
    if (/tag=|affiliate|ref=|clickbank|amzn\.to|shareasale|jvzoo/i.test(url)) extra += 1;
  }
  return tracked.size + extra;
}

function offerKey(url: string): string {
  const t = url.match(/\/api\/aff\/([A-Za-z0-9_-]+)/);
  if (t) return `tracked:${t[1]}`;
  try {
    const u = new URL(url, 'https://placeholder.local');
    return `host:${u.hostname}${u.pathname.split('/').slice(0, 3).join('/')}`;
  } catch {
    return `raw:${url.slice(0, 80)}`;
  }
}

/**
 * Contextual density guard. Flags: >8 total, same offer >3, any paragraph
 * with >1 affiliate link (competing offers side-by-side confuse readers).
 */
export function checkDensity(content: string): DensityReport {
  const paras = splitParagraphs(content);
  const perOffer = new Map<string, number>();
  const crowded: number[] = [];
  let total = 0;

  paras.forEach((para, i) => {
    let count = 0;
    TRACKED_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = TRACKED_RE.exec(para)) !== null) {
      count += 1;
      total += 1;
      const k = offerKey(m[0]);
      perOffer.set(k, (perOffer.get(k) ?? 0) + 1);
    }
    MD_LINK_RE.lastIndex = 0;
    while ((m = MD_LINK_RE.exec(para)) !== null) {
      const url = m[1];
      if (url.includes('/api/aff/')) continue;
      if (/tag=|affiliate|ref=|clickbank|amzn\.to|shareasale|jvzoo/i.test(url)) {
        count += 1;
        total += 1;
        const k = offerKey(url);
        perOffer.set(k, (perOffer.get(k) ?? 0) + 1);
      }
    }
    if (count > 1) crowded.push(i);
  });

  const perOfferCounts = [...perOffer.entries()].map(([key, count]) => ({ key, count }));
  const flags: string[] = [];
  if (total > 8) flags.push(`${total} affiliate placements exceeds the healthy maximum of 8 per article.`);
  for (const { key, count } of perOfferCounts) {
    if (count > 3) flags.push(`Offer ${key} appears ${count} times — consolidate to at most 3 placements.`);
  }
  if (crowded.length > 0) flags.push(`${crowded.length} paragraph(s) stack multiple offers — keep one offer per paragraph.`);

  return { totalAffiliateLinks: total, perOfferCounts, crowdedParagraphs: crowded, flags };
}

function ctaForIntent(intent: string, productName: string): { anchor: string; strength: 'soft' | 'comparison' | 'strong' } {
  if (intent === 'transactional') {
    return { anchor: `Check ${productName} — current price & availability`, strength: 'strong' };
  }
  if (intent === 'commercial') {
    return { anchor: `Compare ${productName} with top alternatives`, strength: 'comparison' };
  }
  return { anchor: `See our recommended pick: ${productName}`, strength: 'soft' };
}

/** CTA strength of existing closing content (deterministic keyword scan). */
export function detectCtaStrength(closingText: string): 'soft' | 'comparison' | 'strong' | 'none' {
  const t = (closingText || '').toLowerCase();
  if (/(buy now|order|checkout|get .* now|limited|discount code|use code)/.test(t)) return 'strong';
  if (/(compare|versus|\bvs\b|alternative|top pick|recommendation)/.test(t)) return 'comparison';
  if (/(learn more|read more|see|check|guide)/.test(t)) return 'soft';
  return 'none';
}

export function ctaMatchesIntent(intent: string, detected: 'soft' | 'comparison' | 'strong' | 'none'): boolean {
  if (intent === 'transactional') return detected === 'strong';
  if (intent === 'commercial') return detected === 'comparison' || detected === 'strong';
  return detected !== 'none';
}

export function recommendCta(intent: string, productName: string): { anchor: string; strength: string; why: string } {
  const cta = ctaForIntent(intent, productName);
  const why =
    intent === 'transactional'
      ? 'Transactional readers have decided — a direct price/availability CTA converts without friction.'
      : intent === 'commercial'
        ? 'Comparison readers are still choosing — frame the CTA around comparing, not buying.'
        : 'Informational readers are learning — a soft recommendation keeps trust while opening the funnel.';
  return { anchor: cta.anchor, strength: cta.strength, why };
}

/**
 * Suggest up to 3 placements: decision section first (high confidence),
 * then intro-adjacent and conclusion fallbacks (medium). Skips sections that
 * already contain the offer's tracked URL.
 */
export function suggestPlacements(
  content: string,
  productName: string,
  intent: string,
  trackedUrl: string,
): PlacementSuggestion[] {
  const paras = splitParagraphs(content);
  const sections = parseSections(content);
  const out: PlacementSuggestion[] = [];
  const cta = ctaForIntent(intent, productName);

  const hasOffer = (from: number, to: number) =>
    paras.slice(from, to).some((p) => p.includes(trackedUrl));

  const decision = sections.find((s) => s.kind === 'comparison' || s.kind === 'verdict' || s.kind === 'review' || s.kind === 'pricing');
  if (decision && !hasOffer(decision.index, decision.index + 4)) {
    out.push({
      kind: decision.kind === 'comparison' ? 'comparison-section' : 'product-section',
      afterParagraph: Math.min(decision.index + 1, paras.length - 1),
      anchorText: cta.anchor,
      rationale: `“${decision.title}” is the decision point — readers here compare and convert.`,
      confidence: 'high',
    });
  }

  if (out.length < 3 && paras.length > 3 && !hasOffer(0, 2)) {
    out.push({
      kind: 'introduction',
      afterParagraph: 1,
      anchorText: `Our top pick: ${productName}`,
      rationale: 'Early placement captures buyer-intent readers before they bounce.',
      confidence: 'medium',
    });
  }

  const lastIdx = paras.length - 1;
  if (out.length < 3 && lastIdx > 2 && !hasOffer(Math.max(0, lastIdx - 1), paras.length)) {
    out.push({
      kind: 'conclusion',
      afterParagraph: lastIdx,
      anchorText: cta.anchor,
      rationale: 'Conclusion CTA converts readers who scrolled without clicking.',
      confidence: 'medium',
    });
  }

  return out.slice(0, 3);
}

// ── Block builders (facts only — unknown fields are omitted, never invented) ──

export interface ProductBoxData {
  productName: string;
  trackedUrl: string;
  anchorText: string;
  network?: string | null;
  commissionText?: string | null;
  audience?: string | null;
  priceText?: string | null;
  ratingText?: string | null;
}

/** Markdown product box + mandatory affiliate disclosure. */
export function buildProductBox(d: ProductBoxData): string {
  const lines = [`### ${d.productName}`, ''];
  if (d.audience) lines.push(`**Best for:** ${d.audience}`, '');
  if (d.priceText) lines.push(`**Price:** ${d.priceText}`, '');
  if (d.ratingText) lines.push(`**Rating:** ${d.ratingText}`, '');
  if (d.network) lines.push(`**Available via:** ${d.network}`, '');
  if (d.commissionText) lines.push(`**Terms:** ${d.commissionText}`, '');
  lines.push(`[${d.anchorText}](${d.trackedUrl})`, '');
  lines.push('> Disclosure: This article contains affiliate links. If you buy through them, we may earn a commission at no extra cost to you.');
  return lines.join('\n');
}

export interface ComparisonRowData {
  productName: string;
  bestFor: string; // targetAudience or '—'
  network: string; // network or '—'
  commission: string; // commission text or '—'
  offerMarkdown: string; // CTA link or '—'
}

/** Markdown comparison table + disclosure. Cells use only supplied facts. */
export function buildComparisonTable(rows: ComparisonRowData[]): string {
  const header = '| Product | Best for | Network | Terms | Offer |';
  const sep = '| --- | --- | --- | --- | --- |';
  const body = rows.map((r) => `| ${r.productName} | ${r.bestFor} | ${r.network} | ${r.commission} | ${r.offerMarkdown} |`);
  return [
    '### Head-to-head comparison',
    '',
    header,
    sep,
    ...body,
    '',
    '> Disclosure: This comparison contains affiliate links. Purchases made through them may earn us a commission.',
  ].join('\n');
}
