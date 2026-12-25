import { describe, expect, it } from 'vitest';
import {
  buildManualLinkSuggestions,
  detectLinkSearchIntent,
  extractLinkTopics,
} from '@/lib/free-tools/internal-link-finder';

describe('Internal Link Finder topic extraction', () => {
  it('filters generic verbs and adverbs while retaining meaningful SEO topics', () => {
    const topics = extractLinkTopics(
      'This article helps you manage XML sitemaps effectively by using robots rules and technical SEO checks.',
    );

    expect(topics).toContain('sitemap');
    expect(topics).toContain('robots');
    expect(topics).toContain('technical');
    expect(topics).not.toContain('help');
    expect(topics).not.toContain('effectively');
    expect(topics).not.toContain('using');
  });

  it('matches plural article topics to singular URL slugs', () => {
    const topics = extractLinkTopics('The guide explains XML sitemaps and index coverage.');
    const suggestions = buildManualLinkSuggestions(
      ['https://blogpilot.ai/free-tools/sitemap-analyzer'],
      topics,
      'informational',
    );

    expect(suggestions).toHaveLength(1);
    expect(suggestions[0].link.title).toBe('Sitemap Analyzer');
    expect(suggestions[0].suggestedAnchor).toBe('sitemap');
  });

  it('keeps the existing robots link workflow working', () => {
    const topics = extractLinkTopics('Review robots rules before allowing crawlers to access the website.');
    const suggestions = buildManualLinkSuggestions(
      ['https://blogpilot.ai/free-tools/robots-txt-generator'],
      topics,
      'informational',
    );

    expect(suggestions.some((item) => item.link.title === 'Robots Txt Generator')).toBe(true);
    expect(suggestions.find((item) => item.link.title === 'Robots Txt Generator')?.suggestedAnchor).toBe('robots');
  });

  it('detects commercial intent without treating generic filler as a topic', () => {
    expect(detectLinkSearchIntent('Compare SEO tools and pricing')).toBe('transactional');
  });
});
