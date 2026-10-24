import type { GrowthOpportunity } from '@/lib/growth/types';
import type { SiteAiSearchAudit } from './site-auditor';

type SiteAuditIssue = SiteAiSearchAudit['topActions'][number];

const severityImpact: Record<SiteAuditIssue['severity'], number> = {
  critical: 90,
  high: 75,
  medium: 55,
  low: 35,
  info: 20,
};

const confidence: Record<SiteAuditIssue['confidence'], GrowthOpportunity['confidence']> = {
  high: 'high',
  medium: 'medium',
  low: 'low',
};

export function auditIssueToGrowthOpportunity(
  root: string,
  issue: SiteAuditIssue,
): GrowthOpportunity {
  const impact = Math.min(100, severityImpact[issue.severity] + Math.min(10, Math.max(0, issue.affectedPages - 1)));
  const category: GrowthOpportunity['category'] =
    issue.area === 'crawl' || issue.area === 'technical'
      ? 'technical'
      : issue.area === 'entity' || issue.area === 'content' || issue.area === 'citation'
        ? 'ai-visibility'
        : 'seo';

  return {
    id: 'ai-search-site:' + issue.id,
    title: issue.title.slice(0, 500),
    category,
    priority: issue.severity === 'critical'
      ? 'critical'
      : issue.severity === 'high'
        ? 'high'
        : issue.severity === 'medium'
          ? 'medium'
          : 'low',
    impact,
    confidence: confidence[issue.confidence],
    effort: issue.severity === 'low' || issue.severity === 'info' ? 'low' : 'medium',
    explanation: issue.evidence + ' ' + issue.why,
    supportingData: {
      rootUrl: root,
      issueId: issue.id,
      area: issue.area,
      severity: issue.severity,
      affectedPages: issue.affectedPages,
      samplePaths: issue.paths.join(' | ').slice(0, 1500),
    },
    recommendedAction: issue.fix,
    actionType: 'fix',
    actionLabel: 'Start fix',
    targetId: root + '::' + issue.id,
    targetKind: 'url',
    factors: [
      { name: 'Severity signal', value: severityImpact[issue.severity], max: 90 },
      { name: 'Affected sampled pages', value: Math.min(10, issue.affectedPages), max: 10 },
      { name: 'Evidence confidence', value: issue.confidence === 'high' ? 10 : issue.confidence === 'medium' ? 7 : 4, max: 10 },
    ],
    isEstimate: true,
    source: 'site-crawl',
  };
}
