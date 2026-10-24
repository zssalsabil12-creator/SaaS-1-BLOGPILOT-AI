'use client';

/**
 * Shared primary-action routing for persisted opportunities.
 * Returns either a dashboard navigation or the one-click meta execution.
 * Every path either works or states its manual step — never a fake success.
 */

import type { DashboardTab } from '@/lib/store';
import type { PersistedOpportunity } from '@/lib/growth/opportunity-store';

export type PrimaryAction =
  | { kind: 'route'; tab: DashboardTab; sessionKey?: string; sessionValue?: string }
  | { kind: 'open-editor'; articleId: string }
  | { kind: 'execute-meta'; articleId: string };

export function primaryActionFor(o: PersistedOpportunity): PrimaryAction {
  if (o.actionType === 'add-affiliate') {
    return { kind: 'route', tab: 'monetization' };
  }
  if (o.actionType === 'generate') {
    const target =
      typeof o.supportingData['target'] === 'string' && o.supportingData['target'].trim().length > 0
        ? (o.supportingData['target'] as string)
        : o.title;
    return { kind: 'route', tab: 'generate-article', sessionKey: 'pendingOpportunity', sessionValue: target };
  }
  if ((o.actionType === 'optimize' || o.actionType === 'refresh') && o.targetKind === 'article' && o.targetId) {
    return { kind: 'open-editor', articleId: o.targetId };
  }
  if (o.actionType === 'counterattack') {
    return { kind: 'route', tab: 'competitors' };
  }
  if (o.actionType === 'close-gap') {
    return { kind: 'route', tab: 'ai-visibility' };
  }
  if (o.targetKind === 'article' && o.targetId) {
    return { kind: 'execute-meta', articleId: o.targetId };
  }
  return { kind: 'route', tab: 'opportunities' };
}
