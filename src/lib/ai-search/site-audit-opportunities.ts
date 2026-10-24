import prisma from '@/lib/prisma';
import type { GrowthOpportunity } from '@/lib/growth/types';
import {
  persistDetectionResults,
  type PersistedOpportunity,
} from '@/lib/growth/opportunity-store';
import { buildOpportunityKey } from '@/lib/growth/lifecycle';
import { auditIssueToGrowthOpportunity } from './site-audit-opportunity-mapper';
import type { SiteAiSearchAudit } from './site-auditor';

export interface SiteAuditWorkflowResult {
  persisted: boolean;
  opportunityCount: number;
  opportunityIdsByIssue: Record<string, string>;
  opportunityStatusByIssue: Record<string, 'NEW' | 'SEEN' | 'SNOOZED' | 'IN_PROGRESS' | 'COMPLETED' | 'DISMISSED' | 'EXPIRED'>;
  resolved: Array<{ id: string; title: string }>;
}

function opportunityKeyFor(root: string, item: GrowthOpportunity, siteId: string | null): string {
  const target = item.targetId ?? (root + '::' + item.id);
  return buildOpportunityKey({
    siteId,
    category: item.category,
    actionType: item.actionType,
    targetKind: item.targetKind,
    target,
    fallbackId: item.id,
  });
}

export async function syncSiteAiSearchOpportunities(
  userId: string,
  siteId: string | null,
  audit: SiteAiSearchAudit,
): Promise<SiteAuditWorkflowResult> {
  if (!siteId) {
    return { persisted: false, opportunityCount: 0, opportunityIdsByIssue: {}, opportunityStatusByIssue: {}, resolved: [] };
  }

  const detected = audit.topActions.map((issue) => auditIssueToGrowthOpportunity(audit.root, issue));
  await persistDetectionResults(userId, siteId, detected, { expireMissing: false });

  const currentKeys = new Set(detected.map((item) => opportunityKeyFor(audit.root, item, siteId)));

  const prior = await prisma.growthOpportunity.findMany({
    where: {
      userId,
      siteId,
      source: 'site-crawl',
      targetKind: 'url',
      status: { in: ['NEW', 'SEEN', 'SNOOZED', 'IN_PROGRESS'] },
    },
    select: { id: true, key: true, title: true, status: true },
    take: 500,
  });

  const resolved = prior.filter((row) => !currentKeys.has(row.key));
  for (const row of resolved) {
    const nextStatus = row.status === 'IN_PROGRESS' ? 'COMPLETED' : 'EXPIRED';
    const decidedAt = new Date();
    await prisma.growthOpportunity.update({
      where: { id: row.id },
      data: {
        status: nextStatus,
        decidedAt,
        ...(nextStatus === 'COMPLETED' ? { completedAt: decidedAt } : {}),
      },
    });
    await prisma.opportunityAction.create({
      data: {
        userId,
        opportunityId: row.id,
        action: 'RECHECK',
        fromStatus: row.status,
        toStatus: nextStatus,
        result: { reason: 'ai-search-recheck-no-longer-detected' },
      },
    }).catch(() => undefined);
  }

  const keys = [...currentKeys];
  const currentRows = keys.length
    ? await prisma.growthOpportunity.findMany({
        where: { userId, siteId, key: { in: keys } },
        select: { id: true, key: true, title: true, status: true },
        take: 100,
      })
    : [];

  const opportunityIdsByIssue: Record<string, string> = {};
  const opportunityStatusByIssue: SiteAuditWorkflowResult['opportunityStatusByIssue'] = {};
  for (const item of detected) {
    const key = opportunityKeyFor(audit.root, item, siteId);
    const row = currentRows.find((candidate) => candidate.key === key);
    if (row) {
      const issueId = String(item.supportingData['issueId'] ?? '');
      if (issueId) {
        opportunityIdsByIssue[issueId] = row.id;
        opportunityStatusByIssue[issueId] = row.status as SiteAuditWorkflowResult['opportunityStatusByIssue'][string];
      }
    }
  }

  return {
    persisted: true,
    opportunityCount: currentRows.length,
    opportunityIdsByIssue,
    opportunityStatusByIssue,
    resolved: resolved.map((row) => ({ id: row.id, title: row.title })),
  };
}

export function applyAuditWorkflowToSiteResult(
  audit: SiteAiSearchAudit,
  workflow: SiteAuditWorkflowResult,
): SiteAiSearchAudit & { workflow: SiteAuditWorkflowResult } {
  return {
    ...audit,
    topActions: audit.topActions.map((issue) => ({
      ...issue,
      opportunityId: workflow.opportunityIdsByIssue[issue.id] ?? null,
      opportunityStatus: workflow.opportunityStatusByIssue[issue.id] ?? null,
    })),
    workflow,
  };
}

export type SiteAuditOpportunity = ReturnType<typeof auditIssueToGrowthOpportunity>;
export type SiteAuditOpportunityRow = PersistedOpportunity;