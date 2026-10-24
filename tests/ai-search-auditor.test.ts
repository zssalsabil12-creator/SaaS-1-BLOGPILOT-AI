import { describe, expect, it } from 'vitest';
import { evaluateAiCrawlerRobots } from '@/lib/ai-search/auditor';

describe('AI Search Auditor robots analysis', () => {
  it('detects an explicitly blocked AI crawler', () => {
    const result = evaluateAiCrawlerRobots(
      'User-agent: OAI-SearchBot\nDisallow: /private\nAllow: /\n',
      '/private/page',
    );
    expect(result.find((item) => item.token === 'OAI-SearchBot')?.status).toBe('blocked');
  });

  it('uses a wildcard robots group when no specific group exists', () => {
    const result = evaluateAiCrawlerRobots(
      'User-agent: *\nDisallow: /admin\nAllow: /\n',
      '/admin/settings',
    );
    expect(result.find((item) => item.token === 'GPTBot')?.status).toBe('blocked');
    expect(result.find((item) => item.token === 'ClaudeBot')?.status).toBe('blocked');
  });

  it('reports crawler access as not mentioned when there is no matching group', () => {
    const result = evaluateAiCrawlerRobots(
      'User-agent: OtherBot\nDisallow: /\n',
      '/page',
    );
    expect(result.every((item) => item.status === 'not-mentioned')).toBe(true);
  });
});
