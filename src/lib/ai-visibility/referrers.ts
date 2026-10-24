/**
 * AI referrer attribution (Phase 8). Observable-only.
 *
 * Classifies the stored HTTP `referer` of tracked affiliate clicks against a
 * maintained list of known AI-assistant domains. A visit counts as
 * AI-originated ONLY when the referrer hostname matches — never inferred
 * from page URLs, and never fabricated when no referrer was recorded.
 * Unknown or missing referrers are reported as such, not as zero AI visits.
 */

export interface AiReferrerSource {
  id: string;
  label: string;
  domains: string[];
}

/** Known AI-assistant referral hosts. Curated, conservative, documented. */
export const AI_REFERRER_SOURCES: AiReferrerSource[] = [
  { id: 'chatgpt', label: 'ChatGPT', domains: ['chatgpt.com', 'chat.openai.com', 'openai.com'] },
  { id: 'perplexity', label: 'Perplexity', domains: ['perplexity.ai', 'www.perplexity.ai'] },
  { id: 'gemini', label: 'Gemini', domains: ['gemini.google.com', 'aistudio.google.com'] },
  { id: 'claude', label: 'Claude', domains: ['claude.ai'] },
  { id: 'copilot', label: 'Copilot', domains: ['copilot.microsoft.com', 'bing.com'] },
  { id: 'grok', label: 'Grok', domains: ['grok.com', 'x.com'] },
  { id: 'meta-ai', label: 'Meta AI', domains: ['meta.ai'] },
  { id: 'you', label: 'You.com', domains: ['you.com'] },
  { id: 'phind', label: 'Phind', domains: ['phind.com'] },
];

function hostOf(referrer: string): string | null {
  try {
    return new URL(referrer).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

/**
 * Classify a stored referrer. Returns the matched source, 'other' for a
 * real but unrecognized host, or 'missing' when nothing was recorded.
 */
export function classifyReferrer(referrer: string | null):
  | { kind: 'ai'; source: AiReferrerSource }
  | { kind: 'other'; host: string | null }
  | { kind: 'missing' } {
  if (!referrer || !referrer.trim()) return { kind: 'missing' };
  const host = hostOf(referrer.trim());
  if (!host) return { kind: 'other', host: null };
  for (const source of AI_REFERRER_SOURCES) {
    if (source.domains.some((d) => host === d || host.endsWith(`.${d}`))) {
      return { kind: 'ai', source };
    }
  }
  return { kind: 'other', host };
}

export interface AiReferralRow {
  sourceId: string;
  sourceLabel: string;
  clicks: number;
  articleIds: string[];
  campaignIds: string[];
  /** Per-currency verified sums (never converted or merged). */
  verified: Array<{ currency: string; cents: number }>;
}

export interface AiReferralStats {
  totalClicks: number;
  classifiedAiClicks: number;
  missingReferrerClicks: number;
  bySource: AiReferralRow[];
  /** True when there is nothing to classify (honest empty state). */
  hasData: boolean;
}

export interface ReferrerClick {
  referrer: string | null;
  articleId: string | null;
  campaignId: string | null;
}

export interface ReferrerRevenue {
  articleId: string | null;
  campaignId: string | null;
  currency: string;
  amountCents: number;
}

/**
 * Aggregate AI-attributed clicks and join verified revenue on the same
 * (article, campaign) attribution the clicks carry. Revenue is matched, not
 * caused: rows where neither article nor campaign overlaps are excluded
 * from per-source revenue (still counted in totals honesty: they aren't).
 */
export function buildAiReferralStats(
  clicks: ReferrerClick[],
  revenues: ReferrerRevenue[],
): AiReferralStats {
  const bySource = new Map<string, { clicks: number; articles: Set<string>; campaigns: Set<string> }>();
  let missing = 0;
  for (const c of clicks) {
    const cls = classifyReferrer(c.referrer);
    if (cls.kind === 'missing') {
      missing += 1;
      continue;
    }
    if (cls.kind !== 'ai') continue;
    const row = bySource.get(cls.source.id) ?? { clicks: 0, articles: new Set<string>(), campaigns: new Set<string>() };
    row.clicks += 1;
    if (c.articleId) row.articles.add(c.articleId);
    if (c.campaignId) row.campaigns.add(c.campaignId);
    bySource.set(cls.source.id, row);
  }

  const rows: AiReferralRow[] = [];
  for (const [sourceId, row] of bySource) {
    const label = AI_REFERRER_SOURCES.find((s) => s.id === sourceId)?.label ?? sourceId;
    const perCurrency = new Map<string, number>();
    for (const r of revenues) {
      const overlaps =
        (r.articleId && row.articles.has(r.articleId)) || (r.campaignId && row.campaigns.has(r.campaignId));
      if (!overlaps) continue;
      perCurrency.set(r.currency, (perCurrency.get(r.currency) ?? 0) + r.amountCents);
    }
    rows.push({
      sourceId,
      sourceLabel: label,
      clicks: row.clicks,
      articleIds: [...row.articles],
      campaignIds: [...row.campaigns],
      verified: [...perCurrency.entries()]
        .map(([currency, cents]) => ({ currency, cents }))
        .sort((a, b) => b.cents - a.cents),
    });
  }
  rows.sort((a, b) => b.clicks - a.clicks);

  const classifiedAiClicks = rows.reduce((s, r) => s + r.clicks, 0);
  return {
    totalClicks: clicks.length,
    classifiedAiClicks,
    missingReferrerClicks: missing,
    bySource: rows,
    hasData: clicks.length > 0,
  };
}
