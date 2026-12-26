import { describe, expect, it } from 'vitest';
import { DEFAULT_INDEXNOW_KEY, filterIndexNowUrls, getIndexNowKey, isValidIndexNowKey } from '@/lib/indexnow';

describe('IndexNow key validation', () => {
  it('uses the built-in public key when no Netlify override is set', () => {
    expect(getIndexNowKey({})).toBe(DEFAULT_INDEXNOW_KEY);
    expect(getIndexNowKey({ INDEXNOW_KEY: '' })).toBe(DEFAULT_INDEXNOW_KEY);
    expect(getIndexNowKey({ INDEXNOW_KEY: ' custom-key-123 ' })).toBe('custom-key-123');
  });
  it('accepts protocol-compatible key strings', () => {
    expect(isValidIndexNowKey('a1b2c3d4')).toBe(true);
    expect(isValidIndexNowKey('abc-DEF-1234')).toBe(true);
    expect(isValidIndexNowKey('  abc-DEF-1234  ')).toBe(true);
  });

  it('rejects missing, short, long, or unsupported key strings', () => {
    expect(isValidIndexNowKey(undefined)).toBe(false);
    expect(isValidIndexNowKey('')).toBe(false);
    expect(isValidIndexNowKey('short')).toBe(false);
    expect(isValidIndexNowKey('abc12345_with_underscore')).toBe(false);
    expect(isValidIndexNowKey('x'.repeat(129))).toBe(false);
  });
});

describe('IndexNow URL filtering', () => {
  it('keeps unique canonical HTTPS URLs on the configured origin', () => {
    const result = filterIndexNowUrls([
      'https://example.com/',
      'https://example.com/free-tools/seo-page-audit',
      'https://example.com/free-tools/seo-page-audit',
    ], 'https://example.com');
    expect(result.urls).toEqual([
      'https://example.com/',
      'https://example.com/free-tools/seo-page-audit',
    ]);
    expect(result.rejected).toBe(0);
  });

  it('rejects other hosts, insecure URLs, query variants, and private routes', () => {
    const result = filterIndexNowUrls([
      'https://attacker.example/page',
      'http://example.com/insecure',
      'https://example.com/free-tools?sort=popular',
      'https://example.com/api/health',
      'https://example.com/dashboard',
      'https://example.com/login',
      'https://example.com/signup',
      'https://example.com/admin',
      'https://example.com/indexnow-key.txt',
      'not-a-url',
    ], 'https://example.com');
    expect(result.urls).toEqual([]);
    expect(result.rejected).toBe(10);
  });
});
