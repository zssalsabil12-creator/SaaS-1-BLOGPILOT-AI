/**
 * Recovery apply (Phase 6). Executes ONLY the brief actions the system can
 * truly perform — monetization blocks (versioned) and meta refresh
 * (versioned). Everything else stays a labeled manual checklist item.
 *
 * Flow: verify ownership → opportunity to IN_PROGRESS → execute each item
 * (partial failures reported, never hidden) → baseline snapshot →
 * EXECUTE audit row carrying {recoveryAppliedAt, version, baseline} for the
 * measurement endpoint. Articles are never touched without snapshots.
 */

import prisma from '@/lib/prisma';
import { applyUserAction, logExecuteAction } from '@/lib/growth/opportunity-store';
import { applyMonetizationBlock, type ApplyBlock } from '@/lib/monetization/apply';
import { applyMetaDescription } from '@/lib/seo/meta';
import type { RecoveryActionKind } from './brief';

export interface RecoveryApplyItem {
  action: RecoveryActionKind;
  /** For monetization blocks. */
  block?: ApplyBlock;
  campaignId?: string;
  compareCampaignIds?: string[];
  anchor?: string;
  placementKind?: 'introduction' | 'early-section' | 'comparison-section' | 'product-section' | 'conclusion' | 'cta';
}

export interface RecoveryApplyResult {
  applied: Array<{ action: RecoveryActionKind; version: number | null; detail: string }>;
  failed: Array<{ action: RecoveryActionKind; error: string }>;
  manual: RecoveryActionKind[];
  version: number | null;
  opportunityId: string | null;
}

const EXECUTABLE: Record<RecoveryActionKind, 'monetization' | 'meta' | 'manual'> = {
  REFRESH_CONTENT: 'manual',
  IMPROVE_TITLE: 'manual',
  IMPROVE_CTA: 'monetization',
  REVIEW_AFFILIATE_OFFER: 'monetization',
  IMPROVE_INTERNAL_LINKS: 'manual',
  UPDATE_COMPARISON: 'monetization',
  UPDATE_METADATA: 'meta',
  IMPROVE_AI_READINESS: 'manual',
};

export function executabilityOf(action: RecoveryActionKind): 'monetization' | 'meta' | 'manual' {
  return EXECUTABLE[action];
}

export async function applyRecoveryActions(
  userId: string,
  opportunityId: string | null,
  articleId: string,
  items: RecoveryApplyItem[],
): Promise<RecoveryApplyResult> {
  if (opportunityId) {
    const opp = await prisma.growthOpportunity.findFirst({ where: { id: opportunityId, userId } });
    if (!opp) {
      throw Object.assign(new Error('Opportunity not found'), { statusCode: 404 });
    }
  }
  const article = await prisma.article.findFirst({ where: { id: articleId, userId }, select: { id: true } });
  if (!article) {
    throw Object.assign(new Error('Article not found'), { statusCode: 404 });
  }
  if (items.length === 0 || items.length > 5) {
    throw Object.assign(new Error('Provide 1–5 recovery actions.'), { statusCode: 400 });
  }

  // Move the opportunity into review/progress when tracked (idempotent).
  if (opportunityId) {
    try {
      const current = await prisma.growthOpportunity.findUnique({ where: { id: opportunityId }, select: { status: true } });
      if (current?.status === 'NEW') await applyUserAction(userId, opportunityId, { kind: 'seen' });
      const afterSeen = await prisma.growthOpportunity.findUnique({ where: { id: opportunityId }, select: { status: true } });
      if (afterSeen?.status === 'SEEN') await applyUserAction(userId, opportunityId, { kind: 'start' });
    } catch { /* already progressed — continue */ }
  }

  const applied: RecoveryApplyResult['applied'] = [];
  const failed: RecoveryApplyResult['failed'] = [];
  const manual: RecoveryActionKind[] = [];
  let lastVersion: number | null = null;

  for (const item of items) {
    const mode = EXECUTABLE[item.action] ?? 'manual';
    if (mode === 'manual') {
      manual.push(item.action);
      continue;
    }
    try {
      if (mode === 'meta') {
        const meta = await applyMetaDescription(userId, articleId);
        lastVersion = meta.version ?? lastVersion;
        applied.push({ action: item.action, version: meta.version, detail: `Meta description refreshed${meta.aiGenerated ? ' (AI wording)' : ''}.` });
      } else {
        const block = item.block ?? (item.action === 'IMPROVE_CTA' ? 'cta' : item.action === 'UPDATE_COMPARISON' ? 'comparison-table' : 'product-box');
        const res = await applyMonetizationBlock(userId, {
          articleId,
          campaignId: item.campaignId,
          compareCampaignIds: item.compareCampaignIds,
          block,
          placementKind: item.placementKind,
          anchor: item.anchor,
          opportunityId,
        });
        lastVersion = res.version ?? lastVersion;
        applied.push({ action: item.action, version: res.version, detail: `Inserted ${block} at paragraph ${res.placementParagraph + 1}.` });
      }
    } catch (err) {
      failed.push({ action: item.action, error: err instanceof Error ? err.message : 'Apply failed' });
    }
  }

  const appliedAt = new Date().toISOString();
  await logExecuteAction(userId, opportunityId, failed.length === 0, {
    recoveryAppliedAt: appliedAt,
    ...(lastVersion === null ? {} : { version: lastVersion }),
    applied: applied.map((a) => a.action),
    failed: failed.map((f) => f.action),
    manual,
  });

  return { applied, failed, manual, version: lastVersion, opportunityId };
}
