import { afterEach, describe, expect, it } from 'vitest';
import sitemap from '@/app/sitemap';
import { GUIDES } from '@/lib/guides';

const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;

afterEach(() => {
  if (originalSiteUrl === undefined) {
    delete process.env.NEXT_PUBLIC_SITE_URL;
  } else {
    process.env.NEXT_PUBLIC_SITE_URL = originalSiteUrl;
  }
});

describe('public XML sitemap', () => {
  it('includes every guide from the canonical guide registry with its real update date', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.test';
    const entries = sitemap();
    const byUrl = new Map(entries.map((entry) => [entry.url, entry]));

    for (const guide of GUIDES) {
      const entry = byUrl.get(`https://example.test/guides/${guide.slug}`);
      expect(entry).toBeDefined();
      expect(entry?.lastModified).toEqual(new Date(guide.updated));
    }
  });

  it('does not mark unrelated pages as freshly modified on every build', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.test';
    const entries = sitemap();

    expect(entries.filter((entry) => !entry.url.includes('/guides/')).every(
      (entry) => entry.lastModified === undefined,
    )).toBe(true);
  });

  it('keeps private application routes out of the public sitemap', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.test';
    const urls = sitemap().map((entry) => entry.url);

    expect(urls.some((url) => /\/dashboard(?:\/|$)/.test(url))).toBe(false);
    expect(urls.some((url) => /\/api(?:\/|$)/.test(url))).toBe(false);
    expect(new Set(urls).size).toBe(urls.length);
  });
});
