import { describe, expect, it } from 'vitest';
import { linkMatches, normalizeUrl, stripProtocol } from '@/lib/serp-url';

describe('normalizeUrl', () => {
  it('strips protocol, www and trailing slashes', () => {
    expect(normalizeUrl('https://example.com/path/')).toBe('example.com/path');
    expect(normalizeUrl('http://www.example.com')).toBe('example.com');
    expect(normalizeUrl('https://www.example.com/a/b/')).toBe('example.com/a/b');
    expect(normalizeUrl('example.com')).toBe('example.com');
  });
});

describe('stripProtocol', () => {
  it('keeps www (used for quoted SERP queries)', () => {
    expect(stripProtocol('https://www.example.com/path/')).toBe('www.example.com/path');
    expect(stripProtocol('http://example.com')).toBe('example.com');
  });
});

describe('linkMatches', () => {
  const target = normalizeUrl('https://example.com/blog/seo');

  it('matches ignoring protocol/www/trailing slash', () => {
    expect(linkMatches('https://example.com/blog/seo/', target)).toBe(true);
    expect(linkMatches('https://www.example.com/blog/seo', target)).toBe(true);
    expect(linkMatches('http://example.com/blog/seo', target)).toBe(true);
  });

  it('ignores query strings on the result link', () => {
    expect(linkMatches('https://example.com/blog/seo?utm_source=x&hl=en', target)).toBe(true);
  });

  it('rejects unrelated paths and empty links', () => {
    expect(linkMatches('https://example.com/blog/other', target)).toBe(false);
    expect(linkMatches('https://example.com/blog/seo-extra', target)).toBe(false);
    expect(linkMatches('', target)).toBe(false);
    expect(linkMatches(null as unknown as string, target)).toBe(false);
  });
});