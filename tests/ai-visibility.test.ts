import { describe, expect, it } from 'vitest';
import {
  assessReadiness,
  assessEvidenceQuality,
  detectCitationPassages,
  externalReferences,
} from '@/lib/ai-visibility/readiness';
import { freshnessOf, READINESS_LIMITATION } from '@/lib/ai-visibility/trust';
import { buildCitationGapsFromData, type CitationArticleInput } from '@/lib/ai-visibility/citation-gaps';

const NOW = new Date('2026-09-04T12:00:00Z').getTime();

function richArticle(over: Partial<CitationArticleInput['article']> = {}) {
  return {
    id: 'a1',
    title: 'Best CRM Software Guide',
    content: [
      '# Best CRM Software Guide',
      '',
      'Customer relationship management (CRM) is defined as software that manages all your company relationships and interactions with customers.',
      '',
      '## Comparison',
      '',
      'We compared the top tools across pricing and features. Our analysis shows clear tiers.',
      '',
      '## FAQ',
      '',
      '### What is a CRM?',
      '',
      'A CRM is defined as a system that centralizes customer data so teams can track every interaction in one place.',
      '',
      'See the [2026 industry report](https://example-research.org/crm-2026) and [pricing methodology](https://docs.example.com/methods) for details. Results show 34% faster follow-up.',
      '',
      '| Tool | Price |',
      '| --- | --- |',
      '| Acme | $29 |',
    ].join('\n'),
    excerpt: 'A complete, practical guide to choosing CRM software for small teams in 2026.',
    updatedAt: new Date(NOW - 10 * 86_400_000),
    targetKeyword: 'best crm software',
    intent: 'commercial',
    siteHost: 'mysite.com',
    ...over,
  };
}

function input(over: Partial<CitationArticleInput> = {}): CitationArticleInput {
  const article = richArticle((over as { article?: object }).article as never);
  return {
    article,
    readiness: assessReadiness({
      title: article.title,
      content: article.content,
      excerpt: article.excerpt,
      updatedAt: article.updatedAt,
      targetKeyword: article.targetKeyword,
      siteHost: article.siteHost,
    }),
    competitors: [],
    gscImpressions28d: 0,
    verifiedCents: 0,
    hasOffer: false,
    commercialMatch: false,
    ...over,
  };
}

describe('readiness engine', () => {
  it('scores deterministically with weighted factors summing to 100', () => {
    const a = assessReadiness({
      title: 'Best CRM Software Guide', content: richArticle().content,
      excerpt: 'x'.repeat(60), updatedAt: new Date(NOW - 5 * 86_400_000),
      targetKeyword: 'best crm software', siteHost: 'mysite.com',
    });
    const b = assessReadiness({
      title: 'Best CRM Software Guide', content: richArticle().content,
      excerpt: 'x'.repeat(60), updatedAt: new Date(NOW - 5 * 86_400_000),
      targetKeyword: 'best crm software', siteHost: 'mysite.com',
    });
    expect(a.score).toBe(b.score);
    expect(a.factors.reduce((s, f) => s + f.max, 0)).toBe(100);
    expect(a.score).toBeGreaterThanOrEqual(60);
    expect(a.trustLevel).toBe('READINESS_SIGNAL');
    expect(a.limitations).toContain(READINESS_LIMITATION);
    // ~950 chars of content → medium confidence per the documented rule.
    expect(a.confidence).toBe('medium');
    const long = assessReadiness({
      title: 'Best CRM Software Guide', content: `${richArticle().content}\n\n${'Padding sentence for length. '.repeat(120)}`,
      excerpt: 'x'.repeat(60), updatedAt: new Date(NOW - 5 * 86_400_000),
      targetKeyword: 'best crm software', siteHost: 'mysite.com',
    });
    expect(long.confidence).toBe('high');
  });

  it('penalizes thin, stale, keyword-less content with low confidence', () => {
    const r = assessReadiness({
      title: 'Stuff', content: 'Short text here.',
      excerpt: null, updatedAt: new Date(NOW - 400 * 86_400_000),
      targetKeyword: null, siteHost: null,
    });
    expect(r.score).toBeLessThan(40);
    expect(r.confidence).toBe('low');
  });

  it('detects citation candidate passages without copying full text', () => {
    const passages = detectCitationPassages(richArticle().content);
    expect(passages.length).toBeGreaterThan(0);
    expect(passages.every((p) => p.length <= 280)).toBe(true);
  });

  it('counts only external, non-affiliate references', () => {
    const refs = externalReferences(
      'See [a](https://example-research.org/x) and [b](/api/aff/123) and [c](https://mysite.com/y).',
      'mysite.com',
    );
    expect(refs).toEqual(['https://example-research.org/x']);
  });

  it('assesses evidence quality per signal without inventing authority', () => {
    const signals = assessEvidenceQuality(richArticle().content, ['https://a.org/1', 'https://b.org/2'], new Date(NOW - 5 * 86_400_000), NOW);
    const byName = Object.fromEntries(signals.map((s) => [s.signal, s.status]));
    expect(byName['Source clarity']).toBe('pass');
    expect(byName['Verifiability']).toBe('pass');
    const empty = assessEvidenceQuality('thin', [], null, NOW);
    expect(empty.find((s) => s.signal === 'Source clarity')?.status).toBe('fail');
    expect(JSON.stringify(signals)).not.toMatch(/authoritative|trustworthy|credible/i);
  });
});

describe('freshness policy', () => {
  it('labels Fresh/Aging/Stale/Unavailable on centralized thresholds', () => {
    expect(freshnessOf(new Date(NOW - 2 * 86_400_000), NOW)).toBe('Fresh');
    expect(freshnessOf(new Date(NOW - 10 * 86_400_000), NOW)).toBe('Aging');
    expect(freshnessOf(new Date(NOW - 30 * 86_400_000), NOW)).toBe('Stale');
    expect(freshnessOf(null, NOW)).toBe('Unavailable');
  });
});

describe('citation gaps (pure core)', () => {
  const rival = {
    domain: 'rival.com',
    keyword: 'best crm software',
    hasFaq: true,
    hasTable: true,
    hasComparison: true,
    hasPricing: true,
    hasCta: true,
    wordCount: 3000,
    freshnessYear: 2026,
    capturedAt: new Date(NOW - 2 * 86_400_000),
  };

  it('emits structure + evidence gaps against stronger rivals', () => {
    const thin = input({
      article: richArticle({ content: 'Intro text only, nothing else here at all.', excerpt: null, updatedAt: new Date(NOW - 5 * 86_400_000) }),
      competitors: [rival],
    });
    const items = buildCitationGapsFromData([thin]);
    const types = items.map((i) => i.supportingData['gapType']);
    expect(types).toContain('STRUCTURE_GAP');
    expect(types).toContain('EVIDENCE_GAP');
    const structural = items.find((i) => i.supportingData['gapType'] === 'STRUCTURE_GAP');
    expect(structural?.confidence).toBe('high');
    expect(structural?.category).toBe('ai-visibility');
    expect(structural?.source).toBe('ai-visibility');
    expect(structural?.supportingData['trustLevel']).toBe('READINESS_SIGNAL');
    expect(structural?.supportingData['limitation']).toBe('readiness-only');
  });

  it('emits freshness gaps only on observed date evidence', () => {
    const staleOwn = input({
      article: richArticle({ updatedAt: new Date('2023-01-05T00:00:00Z') }),
      competitors: [{ ...rival, freshnessYear: 2026 }],
    });
    const items = buildCitationGapsFromData([staleOwn]);
    const fresh = items.find((i) => i.supportingData['gapType'] === 'FRESHNESS_GAP');
    expect(fresh).toBeDefined();
    expect(fresh?.isEstimate).toBe(false);
    expect(fresh?.explanation).toContain('2026');
  });

  it('creates no freshness gap without date evidence', () => {
    const items = buildCitationGapsFromData([input({ competitors: [] })]);
    expect(items.some((i) => i.supportingData['gapType'] === 'FRESHNESS_GAP')).toBe(false);
  });

  it('boosts impact on verified revenue and demand (revenue-aware)', () => {
    const plain = buildCitationGapsFromData([input({ competitors: [rival] })]);
    const rich = buildCitationGapsFromData([input({
      competitors: [rival], verifiedCents: 5000, gscImpressions28d: 3000, commercialMatch: true,
      article: richArticle({ intent: 'commercial' }),
    })]);
    const maxPlain = Math.max(...plain.map((i) => i.impact));
    const maxRich = Math.max(...rich.map((i) => i.impact));
    expect(maxRich).toBeGreaterThan(maxPlain);
  });

  it('caps items per article and never fabricates competitor traffic', () => {
    const items = buildCitationGapsFromData([input({ competitors: [rival, { ...rival, domain: 'rival2.com' }] })]);
    expect(items.length).toBeLessThanOrEqual(3);
    expect(JSON.stringify(items)).not.toMatch(/visitors|traffic of rival|monthly visits/i);
  });

  it('emits original-data gaps as planning actions, never results', () => {
    const body = `${'Background sentence about customer tools. '.repeat(40)}\n\n## Overview\n\n${'Detail sentence with specifics. '.repeat(12)}\n\n## FAQ\n\n### What is a CRM?\n\n${'A CRM centralizes customer data for teams. '.repeat(5)}\n\nSee the [2026 report](https://example-research.org/r).`;
    const items = buildCitationGapsFromData([input({
      article: richArticle({ content: body }),
      competitors: [rival],
    })]);
    const orig = items.find((i) => i.supportingData['gapType'] === 'ORIGINAL_DATA_GAP');
    expect(orig).toBeDefined();
    expect(orig?.actionType).toBe('analyze');
    expect(JSON.stringify(orig)).not.toMatch(/found that|results show|research proves/i);
  });

  it('skips entity gaps without a keyword and stays honest without rivals', () => {
    const noKw = buildCitationGapsFromData([input({ article: richArticle({ targetKeyword: null }), competitors: [rival] })]);
    expect(noKw.some((i) => i.supportingData['gapType'] === 'ENTITY_GAP')).toBe(false);
    const solo = buildCitationGapsFromData([input({ competitors: [] })]);
    // Own-content gaps (structure/evidence/topic) still fire with medium confidence.
    expect(solo.length).toBeGreaterThan(0);
    expect(solo.every((i) => i.confidence !== 'high' || i.supportingData['gapType'] === 'FRESHNESS_GAP')).toBe(true);
  });
});
