import { crawlSite, type CrawlGraph } from '@/lib/site-crawler';
import type { AiSearchAudit, AuditIssue } from './auditor';
import { auditAiSearch } from './auditor';

export interface SiteAuditPage {
  url: string;
  path: string;
  title: string | null;
  audit: AiSearchAudit | null;
  error: string | null;
}

export interface SiteAiSearchAudit {
  root: string;
  auditedAt: string;
  crawl: {
    source: CrawlGraph['source'];
    discoveredPages: number;
    auditedPages: number;
    failedPages: number;
    coverage: number;
    orphanPaths: string[];
  };
  scores: {
    technicalHealth: number | null;
    aiSearchReadiness: number | null;
    citationReadiness: number | null;
  };
  siteSignals: {
    identityNames: string[];
    identityConsistent: boolean;
    noindexPages: number;
    missingCanonicalPages: number;
    missingSchemaPages: number;
    weakEvidencePages: number;
    thinPages: number;
    aiBlockedPages: number;
  };
  topActions: Array<AuditIssue & {
    rank: number;
    affectedPages: number;
    paths: string[];
    opportunityId?: string | null;
    opportunityStatus?: 'NEW' | 'SEEN' | 'SNOOZED' | 'IN_PROGRESS' | 'COMPLETED' | 'DISMISSED' | 'EXPIRED' | null;
  }>;
  workflow?: {
    persisted: boolean;
    opportunityCount: number;
    opportunityIdsByIssue: Record<string, string>;
    opportunityStatusByIssue: Record<string, 'NEW' | 'SEEN' | 'SNOOZED' | 'IN_PROGRESS' | 'COMPLETED' | 'DISMISSED' | 'EXPIRED'>;
    resolved: Array<{ id: string; title: string }>;
  };
  pages: Array<{
    path: string;
    title: string | null;
    technicalHealth: number | null;
    aiSearchReadiness: number | null;
    citationReadiness: number | null;
    issueCount: number;
    status: 'audited' | 'failed';
  }>;
  observedAiVisibility: null;
}

const SEVERITY_RANK: Record<AuditIssue['severity'], number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
  info: 0,
};

function clamp(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function average(values: Array<number | null>): number | null {
  const usable = values.filter((value): value is number => typeof value === 'number');
  if (!usable.length) return null;
  return clamp(usable.reduce((sum, value) => sum + value, 0) / usable.length);
}

function concurrencyLimit(value: number): number {
  return Math.max(1, Math.min(4, Math.round(value)));
}

export function aggregateSiteAudit(
  root: string,
  graph: CrawlGraph,
  results: SiteAuditPage[],
): SiteAiSearchAudit {
  const audited = results.filter((item) => item.audit);
  const audits = audited.map((item) => item.audit as AiSearchAudit);

  const identityNames = Array.from(
    new Set(
      audits
        .flatMap((audit) => audit.entity.names)
        .map((name) => name.trim())
        .filter(Boolean),
    ),
  );

  const issueMap = new Map<
    string,
    AuditIssue & {
      affectedPages: number;
      paths: string[];
    }
  >();

  for (const result of audited) {
    const audit = result.audit as AiSearchAudit;
    for (const issue of audit.issues) {
      const current = issueMap.get(issue.id);
      if (!current) {
        issueMap.set(issue.id, {
          ...issue,
          affectedPages: 1,
          paths: [result.path],
        });
        continue;
      }

      current.affectedPages += 1;
      if (current.paths.length < 12 && !current.paths.includes(result.path)) {
        current.paths.push(result.path);
      }

      if (SEVERITY_RANK[issue.severity] > SEVERITY_RANK[current.severity]) {
        current.severity = issue.severity;
      }

      if (issue.confidence === 'high') current.confidence = 'high';
    }
  }

  if (graph.orphanPaths.length > 0) {
    issueMap.set('orphan-pages', {
      id: 'orphan-pages',
      severity: graph.orphanPaths.length >= 5 ? 'high' : 'medium',
      area: 'crawl',
      title: 'Orphan pages were discovered',
      evidence: graph.orphanPaths.length + ' audited sitemap/crawl page(s) have no inbound internal link in the sampled graph.',
      why: 'Important pages are easier to discover and connect when they are linked from other relevant pages.',
      impact: 'Can weaken crawl discovery and topical/internal-link context.',
      confidence: graph.source === 'sitemap' ? 'medium' : 'low',
      fix: 'Add contextual internal links to these pages from relevant indexable pages.',
      affectedPages: graph.orphanPaths.length,
      paths: graph.orphanPaths.slice(0, 12),
    });
  }

  if (identityNames.length > 1) {
    issueMap.set('site-entity-conflict', {
      id: 'site-entity-conflict',
      severity: 'high',
      area: 'entity',
      title: 'Site-wide entity identity signals conflict',
      evidence: 'Multiple distinct entity names were detected across audited pages: ' + identityNames.slice(0, 8).join(' · '),
      why: 'A stable source identity helps systems connect pages to the same organization or website entity.',
      impact: 'Can weaken entity resolution and source consistency across AI search.',
      confidence: identityNames.length >= 3 ? 'high' : 'medium',
      fix: 'Choose one canonical brand/entity name and align visible brand copy, Open Graph, Organization, and WebSite structured data.',
      affectedPages: audits.filter((audit) => audit.entity.names.length > 0).length,
      paths: audited.slice(0, 12).map((item) => item.path),
    });
  }

  const topActions = Array.from(issueMap.values())
    .sort(
      (a, b) =>
        SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] ||
        b.affectedPages - a.affectedPages,
    )
    .slice(0, 15)
    .map((issue, index) => ({ ...issue, rank: index + 1 }));

  const noindexPages = audits.filter((audit) => audit.crawl.indexability.noindex).length;
  const missingCanonicalPages = audits.filter((audit) => !audit.extraction.canonical).length;
  const missingSchemaPages = audits.filter((audit) => audit.extraction.jsonLdBlocks === 0).length;
  const weakEvidencePages = audits.filter((audit) => audit.evidence.score < 50).length;
  const thinPages = audits.filter((audit) => audit.extraction.visibleWords < 250).length;
  const aiBlockedPages = audits.filter((audit) =>
    audit.crawl.robots.aiBots.some((bot) => bot.status === 'blocked'),
  ).length;

  return {
    root,
    auditedAt: new Date().toISOString(),
    crawl: {
      source: graph.source,
      discoveredPages: graph.pages.length,
      auditedPages: audited.length,
      failedPages: results.filter((item) => item.error).length,
      coverage: graph.pages.length ? clamp((audited.length / graph.pages.length) * 100) : 0,
      orphanPaths: graph.orphanPaths.slice(0, 50),
    },
    scores: {
      technicalHealth: average(audits.map((audit) => audit.scores.technicalHealth)),
      aiSearchReadiness: average(audits.map((audit) => audit.scores.aiSearchReadiness)),
      citationReadiness: average(audits.map((audit) => audit.scores.citationReadiness)),
    },
    siteSignals: {
      identityNames: identityNames.slice(0, 20),
      identityConsistent: identityNames.length <= 1,
      noindexPages,
      missingCanonicalPages,
      missingSchemaPages,
      weakEvidencePages,
      thinPages,
      aiBlockedPages,
    },
    topActions,
    pages: results.map((result) => ({
      path: result.path,
      title: result.title,
      technicalHealth: result.audit?.scores.technicalHealth ?? null,
      aiSearchReadiness: result.audit?.scores.aiSearchReadiness ?? null,
      citationReadiness: result.audit?.scores.citationReadiness ?? null,
      issueCount: result.audit?.issues.length ?? 0,
      status: result.audit ? 'audited' : 'failed',
    })),
    observedAiVisibility: null,
  };
}

async function runWithConcurrency<T>(
  items: T[],
  worker: (item: T) => Promise<void>,
  limit: number,
): Promise<void> {
  let cursor = 0;

  async function consume(): Promise<void> {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      await worker(items[index]);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrencyLimit(limit), items.length) }, () => consume()));
}

export async function auditAiSearchSite(
  rootUrl: string,
  options?: { maxPages?: number; concurrency?: number },
): Promise<SiteAiSearchAudit> {
  const maxPages = Math.max(1, Math.min(20, Math.round(options?.maxPages ?? 12)));
  const graph = await crawlSite(rootUrl, { maxPages });

  const pages = graph.pages.slice(0, maxPages);
  const results: SiteAuditPage[] = pages.map((page) => ({
    url: page.url,
    path: page.path,
    title: page.title ?? null,
    audit: null,
    error: null,
  }));

  await runWithConcurrency(
    results,
    async (result) => {
      try {
        result.audit = await auditAiSearch(result.url);
      } catch (error) {
        result.error = error instanceof Error ? error.message: 'Unable to audit page';
      }
    },
    options?.concurrency ?? 3,
  );

  return aggregateSiteAudit(rootUrl, graph, results);
}
