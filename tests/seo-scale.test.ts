import { describe, expect, it } from 'vitest';
import { ALL_TOOLS, TOOL_CATEGORIES } from '@/lib/free-tools/tool-registry';
import { toolPageMetadata } from '@/lib/free-tools/tool-page';
import { COMPARISONS, COMPARISON_SLUGS, BLOGPILOT_FACTS } from '@/lib/compare/competitors';
import { compareMetadata } from '@/lib/compare/seo';
import sitemap from '@/app/sitemap';
import robots from '@/app/robots';

// Phase 12 §10, §38–40, §58: public SEO surface stays unique, honest, and
// crawl-safe. No duplicate titles, no private URLs, no fake markup.

describe('tool registry SEO uniqueness', () => {
  it('has unique titles and descriptions across all tools', () => {
    const titles = ALL_TOOLS.map((t) => t.title);
    expect(new Set(titles).size).toBe(titles.length);
    const descs = ALL_TOOLS.map((t) => t.description);
    expect(new Set(descs).size).toBe(descs.length);
    for (const t of ALL_TOOLS) {
      expect(t.title.length).toBeGreaterThan(5);
      expect(t.description.length).toBeGreaterThanOrEqual(60);
      expect(t.href).toBe(`/free-tools/${t.slug}`);
    }
  });

  it('every tool resolves metadata with a canonical (no identical template)', () => {
    const seen = new Set<string>();
    for (const t of ALL_TOOLS) {
      const meta = toolPageMetadata(t.slug) as unknown as {
        description?: string; alternates?: { canonical?: string };
      };
      expect(typeof meta.description === 'string' && meta.description.length > 0).toBe(true);
      expect(meta.alternates?.canonical).toContain(t.href);
      expect(seen.has(meta.description as string)).toBe(false);
      seen.add(meta.description as string);
    }
  });

  it('has no empty categories advertised in navigation', () => {
    const counts = new Map<string, number>();
    for (const t of ALL_TOOLS) counts.set(t.category, (counts.get(t.category) ?? 0) + 1);
    for (const c of TOOL_CATEGORIES) {
      if (c.key === 'all') continue;
      // Categories exist for grouping; empty ones must not be dead ends.
      expect(typeof counts.get(c.key)).toBe('number');
    }
  });
});

describe('comparison pages', () => {
  it('ships a small factual set with unique metadata and quality-gate sections', () => {
    expect(COMPARISON_SLUGS.length).toBeLessThanOrEqual(5);
    expect(COMPARISON_SLUGS.length).toBeGreaterThan(0);
    for (const slug of COMPARISON_SLUGS) {
      const facts = COMPARISONS[slug];
      // Quality gate: every required section present and non-empty.
      expect(facts.knownFor.length).toBeGreaterThan(0);
      expect(facts.theirStrengths.length).toBeGreaterThan(0);
      expect(facts.ourLimitations.length).toBeGreaterThan(0);
      expect(facts.ourStrengths.length).toBeGreaterThan(0);
      expect(facts.faq.length).toBeGreaterThan(0);
      expect(facts.bestForThem.length).toBeGreaterThan(10);
      expect(facts.bestForUs.length).toBeGreaterThan(10);
      const meta = compareMetadata(slug) as unknown as { title?: string; description?: string };
      expect(meta.title).toContain(facts.competitor);
      expect(meta.description).not.toContain('cutting-edge');
    }
    // Our own facts mirror billing truth (no invented pricing).
    expect(BLOGPILOT_FACTS.price).toContain('$29');
    expect(BLOGPILOT_FACTS.price).toContain('$199');
  });

  it('never fabricates competitor prices or weaknesses', () => {
    const dump = JSON.stringify(COMPARISONS);
    expect(dump).not.toMatch(/\$\d+\/mo.*(Surfer|Semrush|Frase)/);
    expect(dump).not.toMatch(/scam|terrible|awful|worst/i);
    expect(dump).toMatch(/check.*(their|vendor) site/i);
  });
});

describe('sitemap and robots', () => {
  it('lists only public indexable URLs', () => {
    const urls = sitemap().map((e) => ('url' in e ? (e.url as string) : ''));
    expect(urls.length).toBeGreaterThan(40);
    expect(urls).toContainEqual(expect.stringMatching(/\/free-tools$/));
    for (const slug of COMPARISON_SLUGS) {
      expect(urls).toContainEqual(expect.stringContaining(`/compare/${slug}`));
    }
    for (const u of urls) {
      expect(u).not.toMatch(/\/dashboard|\/api\/|\/login|\?.*=|#cell-/);
      expect(u.startsWith('http')).toBe(true);
    }
  });

  it('blocks private areas while allowing public tools', async () => {
    const r = robots();
    const rules = Array.isArray(r.rules) ? r.rules : [r.rules];
    const flat = JSON.stringify(rules);
    expect(flat).toContain('/api/');
    expect(flat).toContain('/dashboard');
    expect(typeof r.sitemap === 'string' && (r.sitemap as string).endsWith('/sitemap.xml')).toBe(true);
  });

  it('generates the full sitemap fast enough for crawlers', () => {
    const t0 = Date.now();
    const urls = sitemap();
    const ms = Date.now() - t0;
    console.log(`[perf] sitemap: ${urls.length} urls in ${ms}ms`);
    expect(urls.length).toBeGreaterThan(40);
    expect(ms).toBeLessThan(5_000);
  });
});
