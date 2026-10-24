import { describe, expect, it } from 'vitest';
import { aggregateSiteAudit } from '@/lib/ai-search/site-auditor';
import { auditIssueToGrowthOpportunity } from '@/lib/ai-search/site-audit-opportunity-mapper';
import type { CrawlGraph } from '@/lib/site-crawler';
import type { AiSearchAudit } from '@/lib/ai-search/auditor';

const baseAudit = (overrides: Partial<AiSearchAudit>): AiSearchAudit => ({
  url: 'https://example.com/',
  finalUrl: 'https://example.com/',
  checkedAt: new Date().toISOString(),
  http: { status: 200, ok: true, contentType: 'text/html', redirected: false, server: null },
  crawl: {
    robots: {
      found: true,
      status: 200,
      aiBots: [],
      sitemapUrls: ['https://example.com/sitemap.xml'],
    },
    sitemap: { found: true, url: 'https://example.com/sitemap.xml', status: 200 },
    indexability: { noindex: false, evidence: ['No noindex signal detected.'] },
  },
  extraction: {
    title: 'Example',
    description: 'Example page',
    canonical: 'https://example.com/',
    headings: { h1: ['Example'], h2: ['About'], h3: [] },
    visibleWords: 800,
    links: { internal: 8, external: 2 },
    jsonLdBlocks: 1,
    schemaTypes: ['Organization'],
    jsSignals: { scriptCount: 4, visibleTextLow: false, challengeDetected: false },
  },
  entity: { names: ['Example'], consistent: true, evidence: ['Consistent entity signal'] },
  evidence: {
    externalReferences: 2,
    hasAuthor: true,
    hasPublishedDate: true,
    hasModifiedDate: true,
    hasNumbers: true,
    hasCitations: true,
    score: 85,
  },
  scores: { technicalHealth: 90, aiSearchReadiness: 85, citationReadiness: 80 },
  factors: { technical: [], aiSearch: [], citation: [] },
  issues: [],
  actions: [],
  observedAiVisibility: null,
  ...overrides,
});

const graph: CrawlGraph = {
  root: 'https://example.com',
  pages: [
    { url: 'https://example.com/', path: '/', title: 'Home', wordCount: 900, outboundInternal: ['/guide'] },
    { url: 'https://example.com/guide', path: '/guide', title: 'Guide', wordCount: 700, outboundInternal: [] },
  ],
  inboundCount: new Map([['/guide', 1]]),
  orphanPaths: [],
  source: 'sitemap',
  crawledAt: new Date().toISOString(),
};

describe('site-level AI Search audit aggregation', () => {
  it('averages page readiness and reports site coverage', () => {
    const results = [
      { url: graph.pages[0].url, path: '/', title: 'Home', audit: baseAudit({ scores: { technicalHealth: 90, aiSearchReadiness: 80, citationReadiness: 70 } }), error: null },
      { url: graph.pages[1].url, path: '/guide', title: 'Guide', audit: baseAudit({ scores: { technicalHealth: 70, aiSearchReadiness: 60, citationReadiness: 50 } }), error: null },
    ];
    const aggregated = aggregateSiteAudit(graph.root, graph, results);
    expect(aggregated.crawl.coverage).toBe(100);
    expect(aggregated.scores.technicalHealth).toBe(80);
    expect(aggregated.scores.aiSearchReadiness).toBe(70);
    expect(aggregated.scores.citationReadiness).toBe(60);
  });

  it('promotes recurring page issues into prioritized site actions', () => {
    const issue = {
      id: 'schema',
      severity: 'medium' as const,
      area: 'entity' as const,
      title: 'No JSON-LD structured data detected',
      evidence: 'No JSON-LD block was found.',
      why: 'Structured data gives machines explicit page context.',
      impact: 'Weaker entity interpretation.',
      confidence: 'high' as const,
      fix: 'Add valid JSON-LD.',
    };
    const results = graph.pages.map((page) => ({
      url: page.url,
      path: page.path,
      title: page.title ?? null,
      audit: baseAudit({ issues: [issue] }),
      error: null,
    }));
    const aggregated = aggregateSiteAudit(graph.root, graph, results);
    expect(aggregated.topActions[0].id).toBe('schema');
    expect(aggregated.topActions[0].affectedPages).toBe(2);
  });

  it('maps a site audit action into the existing Growth Opportunity contract', () => {
    const issue = {
      id: 'schema',
      severity: 'high' as const,
      area: 'entity' as const,
      title: 'Missing structured data',
      evidence: 'No schema detected.',
      why: 'Machines have less explicit page context.',
      impact: 'Weaker entity interpretation.',
      confidence: 'high' as const,
      fix: 'Add valid JSON-LD.',
      rank: 1,
      affectedPages: 4,
      paths: ['/guide', '/pricing'],
    };
    const opportunity = auditIssueToGrowthOpportunity('https://example.com', issue);
    expect(opportunity.category).toBe('ai-visibility');
    expect(opportunity.actionType).toBe('fix');
    expect(opportunity.source).toBe('site-crawl');
    expect(opportunity.targetId).toBe('https://example.com::schema');
    expect(opportunity.supportingData['affectedPages']).toBe(4);
  });

  it('detects conflicting entity identity names across pages', () => {
    const results = [
      { url: graph.pages[0].url, path: '/', title: 'Home', audit: baseAudit({ entity: { names: ['Example'], consistent: true, evidence: [] } }), error: null },
      { url: graph.pages[1].url, path: '/guide', title: 'Guide', audit: baseAudit({ entity: { names: ['Example AI'], consistent: true, evidence: [] } }), error: null },
    ];
    const aggregated = aggregateSiteAudit(graph.root, graph, results);
    expect(aggregated.siteSignals.identityConsistent).toBe(false);
    expect(aggregated.topActions.some((action) => action.id === 'site-entity-conflict')).toBe(true);
  });
});
