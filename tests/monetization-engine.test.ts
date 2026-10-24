import { describe, expect, it } from 'vitest';
import { markdownToHtml } from '@/lib/markdown-utils';
import {
  normalizeCurrency,
  parseAmountCents,
  formatCents,
  resolveEpc,
  estimateRevenueCents,
  sumByCurrency,
} from '@/lib/monetization/money';
import {
  textRelevance,
  countryCompatibility,
  scoreCandidate,
  MIN_RELEVANCE,
} from '@/lib/monetization/matching';
import { clicksToScore, scoreMonetizationOpportunity } from '@/lib/monetization/scoring';
import { diagnoseMonetizationHealth } from '@/lib/monetization/health';
import {
  splitParagraphs,
  parseSections,
  suggestPlacements,
  checkDensity,
  affiliateLinkCount,
  detectCtaStrength,
  ctaMatchesIntent,
  recommendCta,
  buildProductBox,
  buildComparisonTable,
} from '@/lib/monetization/placements';

const article = {
  title: 'Best Espresso Machines for Home Baristas',
  targetKeyword: 'best espresso machine',
  intent: 'commercial',
  contentHead: 'We tested espresso machines for home baristas. Our top pick brews consistently...',
};

describe('money (deterministic, integer cents)', () => {
  it('parses and formats without float drift', () => {
    expect(parseAmountCents('19.99')).toBe(1999);
    expect(parseAmountCents('$1,234.50')).toBe(123450);
    expect(parseAmountCents('-5')).toBeNull();
    expect(parseAmountCents('12.345')).toBeNull();
    expect(parseAmountCents('abc')).toBeNull();
    expect(formatCents(1999, 'USD')).toBe('19.99 USD');
    expect(formatCents(123450, 'USD')).toBe('1,234.50 USD');
    expect(normalizeCurrency('usd')).toBe('USD');
    expect(normalizeCurrency('USDD')).toBeNull();
  });

  it('resolves calibrated EPC over the generic band', () => {
    expect(resolveEpc(0.73, 'USD')).toEqual({ kind: 'user-calibrated', epc: 0.73, currency: 'USD' });
    expect(resolveEpc(null, null).kind).toBe('generic-band');
    expect(resolveEpc(0.73, null).kind).toBe('generic-band'); // override without currency is ignored
    expect(resolveEpc(-1, 'USD').kind).toBe('generic-band');
  });

  it('estimates ranges deterministically (calibrated ±15%, generic wide)', () => {
    const cal = estimateRevenueCents(100, { kind: 'user-calibrated', epc: 0.73, currency: 'USD' }, 1);
    expect(cal).toEqual({ lowCents: Math.round(7300 * 0.85), highCents: Math.round(7300 * 1.15) });
    const gen = estimateRevenueCents(100, { kind: 'generic-band', low: 0.4, high: 1.6 }, 1);
    expect(gen).toEqual({ lowCents: 4000, highCents: 16000 });
    expect(estimateRevenueCents(0, { kind: 'generic-band', low: 0.4, high: 1.6 }, 1)).toBeNull();
  });

  it('sums verified money per currency without conversion', () => {
    const sums = sumByCurrency([
      { currency: 'USD', amountCents: 100 },
      { currency: 'USD', amountCents: 50 },
      { currency: 'EUR', amountCents: 200 },
    ]);
    expect(sums).toEqual([
      { currency: 'EUR', totalCents: 200, transactions: 1 },
      { currency: 'USD', totalCents: 150, transactions: 2 },
    ]);
  });
});

describe('matching', () => {
  const candidate = {
    campaignId: 'c1',
    linkId: null,
    productName: 'Breville Espresso Machine',
    campaignName: 'Breville home lineup',
    network: 'Amazon',
    country: 'US',
    targetAudience: 'home baristas',
  };

  it('scores topical overlap (title weighted over body)', () => {
    const r = textRelevance(article, 'Breville Espresso Machine home lineup');
    expect(r).toBeGreaterThanOrEqual(MIN_RELEVANCE);
    expect(textRelevance(article, 'dog grooming vacuum cleaner xyz')).toBe(0);
  });

  it('gates country compatibility without penalizing unknowns', () => {
    expect(countryCompatibility('US', 'US').status).toBe('match');
    expect(countryCompatibility('US, UK', 'UK').status).toBe('match');
    expect(countryCompatibility(null, 'US').status).toBe('unknown');
    expect(countryCompatibility('global', 'DE').status).toBe('unknown');
    expect(countryCompatibility('UK', 'US').status).toBe('mismatch');
  });

  it('rejects weak and market-mismatched candidates', () => {
    expect(scoreCandidate(article, candidate, 'US')).not.toBeNull();
    expect(scoreCandidate(article, { ...candidate, country: 'UK' }, 'US')).toBeNull();
    expect(
      scoreCandidate(article, { ...candidate, productName: 'Unrelated dog vacuum xyz', campaignName: null }, 'US'),
    ).toBeNull();
  });
});

describe('opportunity scoring', () => {
  it('weights factors transparently and deterministically', () => {
    const full = {
      relevance: 100, commercialIntent: 100, trafficPotential: 100, offerAvailability: 100,
      historicalClicks: 100, conversionEvidence: 100, placementQuality: 100, limitedData: false,
    };
    expect(scoreMonetizationOpportunity(full).score).toBe(100);
    const zero = { ...full, relevance: 0, commercialIntent: 0, trafficPotential: 0, offerAvailability: 0, historicalClicks: 0, conversionEvidence: 0, placementQuality: 0 };
    expect(scoreMonetizationOpportunity(zero).score).toBe(0);
    const a = scoreMonetizationOpportunity({ ...full, relevance: 50, limitedData: true });
    expect(a.confidence).toBe('low'); // thin data caps confidence, never inflates
    expect(a.factors.reduce((s, f) => s + f.max, 0)).toBe(100);
  });

  it('scales clicks logarithmically', () => {
    expect(clicksToScore(0)).toBe(0);
    expect(clicksToScore(100)).toBe(100);
    expect(clicksToScore(9)).toBeLessThan(clicksToScore(99));
  });
});

describe('health diagnostic', () => {
  const base = {
    intent: 'commercial',
    hasOffer: true,
    bestRelevance: 80,
    offerCountryKnown: true,
    offerCountryMismatch: false,
    decisionSectionExists: true,
    ctaPresent: true,
    ctaMatchesIntent: true,
    affiliateLinkCount: 2,
    densityFlags: [] as string[],
    unsafeLinks: 0,
    clicks30d: 40,
    verifiedRevenueCents: 1500,
    gscImpressions28d: 2000,
  };
  it('passes a healthy article and flags real gaps', () => {
    const h = diagnoseMonetizationHealth(base);
    expect(h.score).toBeGreaterThanOrEqual(85);
    expect(h.needsAttention).toHaveLength(0);
    const bad = diagnoseMonetizationHealth({ ...base, hasOffer: false, bestRelevance: 0, ctaPresent: false, affiliateLinkCount: 0 });
    expect(bad.score).toBeLessThan(60);
    expect(bad.needsAttention.length).toBeGreaterThan(0);
  });

  it('marks limited data explicitly', () => {
    const thin = diagnoseMonetizationHealth({ ...base, clicks30d: 0, verifiedRevenueCents: 0, gscImpressions28d: null });
    expect(thin.limitedData).toBe(true);
  });
});

describe('placements + density + CTA', () => {
  const content = [
    'Intro about espresso machines for beginners.',
    '## Comparison',
    'Machine A vs Machine B on pressure and price.',
    '## Verdict',
    'Our take after two weeks of testing.',
  ].join('\n\n');

  it('finds decision sections and skips occupied ones', () => {
    const sections = parseSections(content);
    expect(sections.map((s) => s.kind)).toContain('comparison');
    const s = suggestPlacements(content, 'Breville Barista', 'commercial', 'https://app.test/api/aff/abc123');
    expect(s.length).toBeGreaterThan(0);
    expect(s[0].kind).toBe('comparison-section');
    expect(s[0].confidence).toBe('high');
    // Offer already present everywhere → no placement.
    const full = `${content}\n\nhttps://app.test/api/aff/abc123 everywhere https://app.test/api/aff/abc123`;
    expect(suggestPlacements(full, 'Breville Barista', 'commercial', 'https://app.test/api/aff/abc123').length).toBeLessThanOrEqual(3);
  });

  it('flags density contextually (no naive per-word rule)', () => {
    expect(checkDensity('clean content, no links').flags).toHaveLength(0);
    const stuffed = Array.from({ length: 9 }, (_, i) => `Para ${i} https://app.test/api/aff/l${i}`).join('\n\n');
    const d = checkDensity(stuffed);
    expect(d.totalAffiliateLinks).toBe(9);
    expect(d.flags.length).toBeGreaterThan(0);
    const repeated = `A https://app.test/api/aff/same\n\nB https://app.test/api/aff/same\n\nC https://app.test/api/aff/same\n\nD https://app.test/api/aff/same`;
    expect(checkDensity(repeated).flags.some((f) => f.includes('4 times'))).toBe(true);
    const crowded = `Buy https://app.test/api/aff/one and https://app.test/api/aff/two today`;
    expect(checkDensity(crowded).crowdedParagraphs).toEqual([0]);
    expect(affiliateLinkCount('nothing here')).toBe(0);
  });

  it('maps CTA strength to intent and detects mismatches', () => {
    expect(detectCtaStrength('Buy now, limited offer')).toBe('strong');
    expect(detectCtaStrength('Compare the top three options')).toBe('comparison');
    expect(detectCtaStrength('Just some closing thoughts here')).toBe('none');
    expect(ctaMatchesIntent('transactional', 'strong')).toBe(true);
    expect(ctaMatchesIntent('transactional', 'soft')).toBe(false);
    expect(ctaMatchesIntent('commercial', 'comparison')).toBe(true);
    expect(recommendCta('commercial', 'X').strength).toBe('comparison');
  });

  it('builds boxes/tables from facts only, always with disclosure', () => {
    const box = buildProductBox({
      productName: 'Breville Barista',
      trackedUrl: 'https://app.test/api/aff/abc',
      anchorText: 'Check price',
      network: 'Amazon',
      commissionText: null,
      audience: 'home baristas',
      priceText: null,
      ratingText: null,
    });
    expect(box).toContain('Breville Barista');
    expect(box).toContain('Disclosure:');
    expect(box).not.toContain('Price:');
    expect(box).not.toContain('Rating:');
    const table = buildComparisonTable([
      { productName: 'A', bestFor: '—', network: '—', commission: '—', offerMarkdown: '[A](https://x)' },
      { productName: 'B', bestFor: 'espresso', network: 'CJ', commission: '5%', offerMarkdown: '[B](https://y)' },
    ]);
    expect(table).toContain('| A |');
    expect(table).toContain('Disclosure:');
  });

  it('renders tracked hops with rel=sponsored at publish time', () => {
    const html = markdownToHtml('[Check price](https://app.test/api/aff/abc123)');
    expect(html).toContain('rel="sponsored noopener"');
    const editorial = markdownToHtml('[Read the guide](/guides/espresso)');
    expect(editorial).toContain('rel="noopener noreferrer"');
    expect(editorial).not.toContain('sponsored');
  });

  it('splits paragraphs for insertion math', () => {
    expect(splitParagraphs('a\n\n\nb\n\n')).toEqual(['a', 'b']);
  });
});
