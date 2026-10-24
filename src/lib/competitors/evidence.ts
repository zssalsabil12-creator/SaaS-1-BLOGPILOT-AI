/**
 * Structural evidence extraction from a fetched competitor page (pure,
 * Phase 7). Only structure and short signals — headings (capped), boolean
 * feature flags, word count, freshness year. Never full text, never copied
 * content: downstream consumers get headings + flags, not article bodies.
 */

import type { PageSnapshot } from '@/lib/scraper';

export interface PageEvidence {
  title: string | null;
  h1: string[];
  headings: string[];
  wordCount: number;
  hasFaq: boolean;
  hasTable: boolean;
  hasComparison: boolean;
  hasPricing: boolean;
  hasCta: boolean;
  /** Highest year mentioned (freshness), null when none found. */
  freshnessYear: number | null;
  /** 0–100 commercial intensity + the matched signals. */
  commercialScore: number;
  commercialSignals: string[];
}

const COMPARISON_RE = /\b(vs\.?|versus|comparison|compared?|alternatives?|head-to-head|which (one|is better))\b/i;
const PRICING_RE = /\$\s?\d|pricing|plans?\s+(and|&)?\s*pricing|cost per|\bprice\b|discount|coupon/i;
const CTA_RE = /\b(buy now|get started|try (it )?free|sign up|start (free|today)|order now|add to cart|shop now|book a (call|demo)|affiliate disclosure|as an affiliate)\b/i;
const FAQ_RE = /\bfaq\b|frequently asked|common questions/i;

function cleanHeadings(list: string[] | undefined, cap: number): string[] {
  if (!list) return [];
  const out: string[] = [];
  for (const h of list) {
    const t = h.replace(/\s+/g, ' ').trim().slice(0, 140);
    if (t && !out.includes(t)) out.push(t);
    if (out.length >= cap) break;
  }
  return out;
}

export function extractPageEvidence(snap: PageSnapshot): PageEvidence {
  const headings = [
    ...cleanHeadings(snap.h1, 3).map(h => ({ t: h, h1: true })),
    ...cleanHeadings(snap.h2, 12).map(h => ({ t: h, h1: false })),
    ...cleanHeadings(snap.h3, 8).map(h => ({ t: h, h1: false })),
  ];
  const headingTexts = headings.map(h => h.t);
  const joined = headingTexts.join('\n');
  const snippet = (snap.textSnippet || '').slice(0, 3000);

  const hasFaq = FAQ_RE.test(joined) || /faq/i.test(snippet.slice(0, 500));
  const hasTable = /<table/i.test(snippet) || /\|.+\|/.test(snippet);
  const hasComparison = COMPARISON_RE.test(joined) || COMPARISON_RE.test(snippet.slice(0, 1500));
  const hasPricing = PRICING_RE.test(joined) || PRICING_RE.test(snippet.slice(0, 1500));
  const hasCta = CTA_RE.test(joined) || CTA_RE.test(snippet.slice(0, 2000));

  const years = snippet.match(/20[12]\d/g)?.map(Number) ?? [];
  const freshnessYear = years.length ? Math.max(...years) : null;

  const signals: string[] = [];
  if (hasComparison) signals.push('comparison section');
  if (hasPricing) signals.push('pricing content');
  if (hasCta) signals.push('conversion CTA');
  if (hasTable) signals.push('comparison/data table');
  const commercialScore = Math.min(100, signals.length * 30);

  return {
    title: snap.title?.slice(0, 200) ?? null,
    h1: cleanHeadings(snap.h1, 3),
    headings: headingTexts.slice(0, 20),
    wordCount: snap.wordCount || 0,
    hasFaq,
    hasTable,
    hasComparison,
    hasPricing,
    hasCta,
    freshnessYear,
    commercialScore,
    commercialSignals: signals,
  };
}

/** Commercial intent bucket from a 0–100 commercial score. */
export function commercialBucket(score: number): 'high' | 'medium' | 'low' {
  if (score >= 60) return 'high';
  if (score >= 30) return 'medium';
  return 'low';
}
