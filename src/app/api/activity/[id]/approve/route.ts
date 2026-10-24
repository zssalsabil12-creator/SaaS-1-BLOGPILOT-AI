import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { logActivity } from '@/lib/agent-governance';
import { applyLinks } from '@/lib/internal-links';
import { computeSeoScore } from '@/lib/seo-score';
import { resolveSitePolicy } from '@/lib/autopilot/policy';
import { executeDecision } from '@/lib/autopilot/execute';
import { ACTION_EXECUTOR, ACTION_RISK, type AutopilotActionKind } from '@/lib/autopilot/risk';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';

/**
 * Executes a previously approved queued action.
 * Only whitelisted action kinds are executable — everything else is rejected
 * so a tampered payload can never escalate into an unsafe operation.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }

  const { id } = await params;

  try {
    const activity = await prisma.agentActivity.findFirst({
      where: { id, userId, status: 'pending_approval' },
    });
    if (!activity) {
      return NextResponse.json({ ok: false, error: 'Pending action not found' }, { status: 404 });
    }

    const payload = (activity.payload || {}) as any;
    let resultDetail = '';

    if (payload.kind === 'internal-links' && activity.action === 'apply-internal-links') {
      // Snapshot before mutating.
      await import('@/lib/content-versions').then(v =>
        v.snapshotVersion(userId, payload.articleId, `before-approved-links-${activity.executionId.slice(0, 8)}`)
      );
      const applied = await applyLinks(userId, payload.articleId, payload.targets || []);
      resultDetail = `${applied.applied} internal link(s) applied.`;

      const article = await prisma.article.findFirst({
        where: { id: payload.articleId, userId },
        select: { title: true, content: true, excerpt: true, targetKeyword: true },
      });
      if (article) {
        const seo = computeSeoScore(article);
        await prisma.article.update({ where: { id: payload.articleId }, data: { seoScore: seo.score } });
      }
    } else if (payload.kind === 'disable-links' && activity.action === 'disable-broken-affiliate') {
      const ids: string[] = Array.isArray(payload.linkIds) ? payload.linkIds.slice(0, 50) : [];
      // Ownership guard: only links belonging to this user.
      const res = await prisma.link.updateMany({
        where: { id: { in: ids }, userId },
        data: { active: false, safetyStatus: 'UNSAFE', safetyReason: 'Deactivated via approval queue' },
      });
      resultDetail = `${res.count} affiliate link(s) deactivated.`;
    } else if (payload.kind === 'autopilot' && typeof payload.autopilotAction === 'string') {
      // Phase 9: approval-gated autopilot proposals execute through the same
      // spine as automatic runs (ownership + idempotency + safety re-checked
      // server-side). Proposal-only and HIGH-risk kinds record the approval
      // and route to the existing manual flow — approval never mutates.
      const kind = payload.autopilotAction as AutopilotActionKind;
      const siteId = typeof payload.siteId === 'string' ? payload.siteId : activity.siteId;
      if (!siteId) {
        return NextResponse.json({ ok: false, error: 'Proposal has no site context.' }, { status: 422 });
      }
      const policy = await resolveSitePolicy(userId, siteId);
      if (!policy) {
        return NextResponse.json({ ok: false, error: 'Site not found' }, { status: 404 });
      }
      if (ACTION_EXECUTOR[kind] === 'proposal' || ACTION_RISK[kind] === 'HIGH') {
        const manualNext = typeof payload.manualNext === 'string' ? payload.manualNext : 'opportunities';
        await prisma.agentActivity.update({
          where: { id: activity.id },
          data: {
            status: 'approved',
            afterState: {
              executedAt: new Date().toISOString(),
              approved: true,
              manualNext,
              note: 'Approved by owner — perform via the linked flow. Approval never auto-mutates.',
            } as never,
            decidedAt: new Date(),
          },
        });
        return NextResponse.json({ ok: true, data: { approved: true, manualNext } });
      }
      const evidence = Array.isArray(payload.evidence)
        ? (payload.evidence as unknown[]).filter((e): e is string => typeof e === 'string')
        : [];
      const outcome = await executeDecision(userId, policy, {
        opportunityId: String(payload.opportunityId ?? ''),
        opportunityTitle: activity.targetLabel ?? kind,
        category: 'seo',
        action: kind,
        risk: ACTION_RISK[kind],
        verdict: 'approval',
        blockReason: null,
        evidence,
        expectedObjective: activity.reason ?? '',
        effort: 'medium',
        rollback: typeof payload.rollback === 'string' ? payload.rollback : '',
        effectivePriority: 0,
        priorityBreakdown: [],
        execKey: typeof payload.execKey === 'string' ? payload.execKey : activity.executionId,
        fingerprint: '',
        context: {
          articleId: typeof payload.articleId === 'string' ? payload.articleId : null,
          campaignId: typeof payload.campaignId === 'string' ? payload.campaignId : null,
          linkIds: typeof payload.linkIds === 'string' ? payload.linkIds : null,
          path: typeof payload.path === 'string' ? payload.path : null,
          linkTitle: typeof payload.linkTitle === 'string' ? payload.linkTitle : null,
        },
        deferred: false,
        forcedApprovalNote: null,
      }, { actionsLeft: 1000, contentModsLeft: 1000, aiCallsLeft: 1000, externalCallsLeft: 1000 }, { viaApproval: true });
      if (outcome.status === 'failed') {
        await prisma.agentActivity.updateMany({
          where: { id, userId, status: 'pending_approval' },
          data: { status: 'failed', error: outcome.detail.slice(0, 300), decidedAt: new Date() },
        });
        return NextResponse.json({ ok: false, error: outcome.detail }, { status: 500 });
      }
      if (outcome.status === 'blocked') {
        await prisma.agentActivity.updateMany({
          where: { id, userId, status: 'pending_approval' },
          data: { status: 'failed', error: outcome.detail.slice(0, 300), decidedAt: new Date() },
        });
        return NextResponse.json({ ok: false, error: outcome.detail }, { status: 422 });
      }
      resultDetail = outcome.detail;
    } else {
      await logActivity({
        userId, siteId: activity.siteId, executionId: activity.executionId,
        agent: 'system', action: activity.action,
        status: 'failed', error: 'Unsupported action kind for approval execution',
      });
      return NextResponse.json({ ok: false, error: 'This queued action is no longer executable.' }, { status: 422 });
    }

    await prisma.agentActivity.update({
      where: { id: activity.id },
      data: { status: 'success', afterState: { executedAt: new Date().toISOString(), detail: resultDetail }, decidedAt: new Date() },
    });

    return NextResponse.json({ ok: true, data: { detail: resultDetail } });
  } catch (error) {
    console.error('Approve action error:', error);
    try {
      await prisma.agentActivity.updateMany({
        where: { id, userId, status: 'pending_approval' },
        data: { status: 'failed', error: getErrorMessage(error)?.slice(0, 300), decidedAt: new Date() },
      });
    } catch {}
    return NextResponse.json({ ok: false, error: 'Execution failed — nothing was changed.' }, { status: 500 });
  }
}
