import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { explainDecision } from '@/lib/autopilot/assist';
import { ACTION_RISK, type AutopilotActionKind } from '@/lib/autopilot/risk';
import type { AutopilotDecision } from '@/lib/autopilot/decide';

const bodySchema = z.object({ activityId: z.string().min(1).max(64) });

/**
 * "Why did you do this?" — AI wording over the STORED decision facts of one
 * autopilot activity row (proposal or execution). The row's payload carries
 * the evidence captured at decision time; nothing is re-fetched or invented.
 * Cached 24h; deterministic fallback when the provider is unavailable.
 */
export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`autopilot-explain:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
  }
  const row = await prisma.agentActivity.findFirst({
    where: { id: parsed.data.activityId, userId },
    select: { action: true, targetLabel: true, reason: true, payload: true, afterState: true, executionId: true },
  });
  if (!row) {
    return NextResponse.json({ ok: false, error: 'Activity not found' }, { status: 404 });
  }
  if (!row.action.startsWith('autopilot-')) {
    return NextResponse.json({ ok: false, error: 'Explanations are available for autopilot actions only' }, { status: 400 });
  }
  const payload = (row.payload ?? {}) as Record<string, unknown>;
  const action = (typeof payload['autopilotAction'] === 'string' ? payload['autopilotAction'] : 'analyze') as AutopilotActionKind;
  const evidence = Array.isArray(payload['evidence'])
    ? (payload['evidence'] as unknown[]).filter((e): e is string => typeof e === 'string').slice(0, 8)
    : [row.reason ?? 'No stored reason.'].slice(0, 8);
  const decision: AutopilotDecision = {
    opportunityId: typeof payload['opportunityId'] === 'string' ? payload['opportunityId'] : '',
    opportunityTitle: row.targetLabel ?? 'Autopilot action',
    category: 'seo',
    action,
    risk: (typeof payload['risk'] === 'string' ? payload['risk'] : ACTION_RISK[action] ?? 'LOW') as AutopilotDecision['risk'],
    verdict: row.action.startsWith('autopilot-exec:') ? 'auto' : 'approval',
    blockReason: null,
    evidence,
    expectedObjective: row.reason ?? '',
    effort: 'medium',
    rollback: typeof payload['rollback'] === 'string' ? payload['rollback'] : '',
    effectivePriority: 0,
    priorityBreakdown: [],
    execKey: typeof payload['execKey'] === 'string' ? payload['execKey'] : row.executionId,
    fingerprint: '',
    context: {},
    deferred: false,
    forcedApprovalNote: null,
  };
  try {
    const out = await explainDecision(decision, decision.execKey || row.executionId);
    return NextResponse.json({ ok: true, data: { ...out.data, aiPowered: out.aiPowered } });
  } catch (error) {
    console.error('autopilot explain error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to generate explanation' }, { status: 500 });
  }
}
