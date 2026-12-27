import { describe, expect, it } from 'vitest';
import {
  getAffiliateLinkSignals,
  hasCommonAffiliateTrackingParameter,
  MAX_AFFILIATE_LINKS,
  parseAffiliateLinkInput,
} from '@/lib/free-tools/affiliate-link-checker';

describe('affiliate link checker input parsing', () => {
  it('normalizes protocol-less URLs and removes duplicate anchors', () => {
    const parsed = parseAffiliateLinkInput('example.com/deal#top\nhttps://example.com/deal#details');
    expect(parsed.urls).toEqual(['https://example.com/deal']);
    expect(parsed.invalid).toEqual([]);
  });

  it('accepts URLs copied from HTML href attributes and numbered lists', () => {
    const parsed = parseAffiliateLinkInput('1. <a href="https://track.example/click?id=abc">Offer</a>\n- https://shop.example/item');
    expect(parsed.urls).toEqual([
      'https://track.example/click?id=abc',
      'https://shop.example/item',
    ]);
  });

  it('rejects unsupported protocols, credentials, malformed URLs, and overlong URLs', () => {
    const parsed = parseAffiliateLinkInput([
      'javascript:alert(1)',
      'ftp://example.com/file',
      'https://user:secret@example.com',
      'not a valid URL with spaces',
      `https://example.com/${'x'.repeat(2_050)}`,
    ].join('\n'));
    expect(parsed.urls).toEqual([]);
    expect(parsed.invalid).toHaveLength(5);
  });

  it('accepts protocol-less domain names with explicit ports', () => {
    const parsed = parseAffiliateLinkInput('tracking.example:8443/click?id=abc');
    expect(parsed.urls).toEqual(['https://tracking.example:8443/click?id=abc']);
    expect(parsed.invalid).toEqual([]);
  });

  it('limits a batch to six unique valid URLs and reports overflow', () => {
    const parsed = parseAffiliateLinkInput(Array.from({ length: 8 }, (_, i) => `https://example.com/${i}`).join('\n'));
    expect(parsed.urls).toHaveLength(MAX_AFFILIATE_LINKS);
    expect(parsed.overflow).toBe(2);
  });

  it('ignores blank lines and deduplicates repeated URLs', () => {
    const parsed = parseAffiliateLinkInput('\nhttps://example.com/a\n\nhttps://example.com/a\n');
    expect(parsed.urls).toHaveLength(1);
  });
});

describe('affiliate link tracking and destination signals', () => {
  it('detects common affiliate query keys but not generic UTM values', () => {
    expect(hasCommonAffiliateTrackingParameter(['https://shop.example/?aff_id=123'])).toBe(true);
    expect(hasCommonAffiliateTrackingParameter(['https://shop.example/?utm_source=newsletter'])).toBe(false);
  });

  it('compares HTTPS and final destination host without overstating tracking proof', () => {
    const signals = getAffiliateLinkSignals(
      'http://track.example/click?subid=abc',
      'https://merchant.example/product',
      ['https://track.example/click?subid=abc'],
    );
    expect(signals).toEqual({
      originalUsesHttps: false,
      finalUsesHttps: true,
      destinationHostChanged: true,
      hasCommonTrackingParameter: true,
    });
  });

  it('handles invalid URLs without throwing', () => {
    expect(getAffiliateLinkSignals('bad', 'also bad')).toEqual({
      originalUsesHttps: false,
      finalUsesHttps: false,
      destinationHostChanged: false,
      hasCommonTrackingParameter: false,
    });
  });
});
