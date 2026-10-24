import { describe, expect, it } from 'vitest';
import { ALL_TOOLS, TOOL_CATEGORIES } from '@/lib/free-tools/tool-registry';
import { evaluateAiCrawlerRobots } from '@/lib/ai-search/auditor';
import { analyzeAnswerReadiness, buildSchemaMarkup } from '@/lib/free-tools/geo-layer2';
import { compareGeoAudits } from '@/lib/free-tools/geo-compare';

describe('GEO free tools', () => {
  it('registers every public GEO tool with a unique route', () => {
    const slugs = [
      'geo-audit',
      'ai-citation-readiness',
      'ai-crawler-checker',
      'entity-consistency',
      'ai-content-structure',
      'geo-score',
      'schema-markup-generator',
      'citation-source-checker',
      'ai-answer-optimizer',
      'geo-compare',
    ];

    const tools = ALL_TOOLS.filter((tool) => slugs.includes(tool.slug));
    expect(tools).toHaveLength(slugs.length);
    expect(new Set(tools.map((tool) => tool.href)).size).toBe(slugs.length);
    expect(tools.every((tool) => tool.category === 'geo')).toBe(true);
    expect(TOOL_CATEGORIES.some((category) => category.key === 'geo')).toBe(true);
  });

  it('keeps crawler states explicit instead of treating omission as blocked', () => {
    const robots = [
      'User-agent: OAI-SearchBot',
      'Allow: /',
      '',
      'User-agent: GPTBot',
      'Disallow: /private',
    ].join('\n');

    const checks = evaluateAiCrawlerRobots(robots, '/article');
    const openaiSearch = checks.find((bot) => bot.token === 'OAI-SearchBot');
    const gpt = checks.find((bot) => bot.token === 'GPTBot');
    const claude = checks.find((bot) => bot.token === 'ClaudeBot');

    expect(openaiSearch?.status).toBe('allowed');
    expect(gpt?.status).toBe('allowed');
    expect(claude?.status).toBe('not-mentioned');
  });

  it('marks a crawler blocked when its robots rule explicitly disallows the path', () => {
    const robots = [
      'User-agent: OAI-SearchBot',
      'Disallow: /',
    ].join('\n');

    const checks = evaluateAiCrawlerRobots(robots, '/article');
    expect(checks.find((bot) => bot.token === 'OAI-SearchBot')?.status).toBe('blocked');
  });

  it('builds entity-aware JSON-LD without fabricating empty fields', () => {
    const schema = buildSchemaMarkup({
      kind: 'Organization',
      name: 'Example Brand',
      url: 'https://example.com',
      sameAs: ['https://linkedin.com/company/example', 'not-a-url'],
    });

    expect(schema['@type']).toBe('Organization');
    expect(schema.name).toBe('Example Brand');
    expect(schema.sameAs).toEqual(['https://linkedin.com/company/example']);
    expect(schema).not.toHaveProperty('description');

    const website = buildSchemaMarkup({
      kind: 'WebSite',
      name: 'Example Brand',
      url: 'https://example.com',
    });
    expect(website).not.toHaveProperty('potentialAction');

    const person = buildSchemaMarkup({
      kind: 'Person',
      name: 'Example Author',
      logo: 'https://example.com/logo.png',
      image: 'https://example.com/person.jpg',
      url: 'not-a-url',
    });
    expect(person).not.toHaveProperty('logo');
    expect(person.image).toBe('https://example.com/person.jpg');
    expect(person).not.toHaveProperty('url');

    const article = buildSchemaMarkup({
      kind: 'Article',
      name: 'Example Article',
      url: 'https://example.com/article',
      image: 'not-a-url',
      datePublished: '2026-99-99',
      dateModified: '2026-10-05',
    });
    expect(article).not.toHaveProperty('image');
    expect(article).not.toHaveProperty('datePublished');
    expect(article.dateModified).toBe('2026-10-05');
  });

  it('compares GEO scores and prioritizes observable gaps', () => {
    const base = {
      scores: { technicalHealth: 70, aiSearchReadiness: 60, citationReadiness: 50 },
      evidence: { score: 40 },
      factors: {
        technical: [{ name: 'Canonical', score: 10, max: 10, evidence: ['Present'] }],
        aiSearch: [{ name: 'Structure', score: 8, max: 10, evidence: ['Strong headings'] }],
        citation: [{ name: 'Sources', score: 5, max: 10, evidence: ['One source'] }],
      },
      issues: [{ id: 'x', severity: 'high' as const, area: 'evidence' as const, title: 'Needs sources', evidence: 'None', why: 'Weak traceability', impact: 'Lower confidence', confidence: 'high' as const, fix: 'Add primary sources' }],
    };
    const result = compareGeoAudits(base as never, { ...base, scores: { technicalHealth: 80, aiSearchReadiness: 70, citationReadiness: 60 }, evidence: { score: 60 }, issues: [] } as never);
    expect(result.scoreAverages.b).toBeGreaterThan(result.scoreAverages.a);
    expect(result.strongestPage).toBe('B');
    expect(result.differentiators[0].page).toBe('A');
  });

  it('scores answer structure from observable content signals', () => {
    const result = analyzeAnswerReadiness(
      'What is GEO?\n\n## Direct answer\nGEO is the practice of improving how clearly content can be discovered, interpreted, and cited by AI-search systems.\n\n- Clear definition\n- Evidence links\n\nSources: https://example.com/source',
    );

    expect(result.directAnswerSignal).toBe(true);
    expect(result.headingCount).toBeGreaterThan(0);
    expect(result.listCount).toBeGreaterThan(0);
    expect(result.citationSignals).toBeGreaterThan(0);
    expect(result.score).toBeGreaterThan(50);
  });
});
