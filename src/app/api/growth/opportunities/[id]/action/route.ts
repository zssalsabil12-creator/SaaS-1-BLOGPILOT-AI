import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { applyUserAction } from '@/lib/growth/opportunity-store';
import { SNOOZE_PRESETS, DISMISS_REASONS } from '@/lib/growth/lifecycle';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';

const bodySchema = z.object({
  action: z.enum(['seen', 'start', 'snooze', 'dismiss', 'complete']),
  snoozePreset: z.enum(SNOOZE_PRESETS).optional(),
  snoozedUntil: z.string().max(64).optional(),
  reason: z.enum(DISMISS_REASONS).optional(),
}).refine(
  (v) => v.action !== 'snooze' || v.snoozePreset !== undefined || v.snoozedUntil !== undefined,
  { message: 'snooze requires a preset or snoozedUntil', path: ['snoozePreset'] },
);

/**
 * Single lifecycle-mutation endpoint (tenant-scoped by userId + row id).
 * Transition validity is enforced centrally in lifecycle.ts; ownership is
 * enforced by the store query (foreign ids yield 404, never leak).
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!id || id.length > 64) {
    return NextResponse.json({ ok: false, error: 'Invalid opportunity id' }, { status: 400 });
  }
  // Workspace-aware lifecycle (manager+); tenancy resolves via the row's site.
  let userId: string;
  try {
    const { authorizeOpportunity } = await import('@/lib/agency/route-scope');
    ({ ownerId: userId } = (await authorizeOpportunity(req, id, 'manager')).scope);
  } catch (e) {
    const code = getErrorStatus(e) === 401 ? 401 : 403;
    return NextResponse.json({ ok: false, error: getErrorMessage(e, 'Access denied') }, { status: code });
  }
  const rl = await checkRateLimit(`growth-action:${userId}`, RATE_LIMITS.auth);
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
  try {
    const item = await applyUserAction(userId, id, {
      kind: parsed.data.action,
      snoozePreset: parsed.data.snoozePreset,
      snoozedUntil: parsed.data.snoozedUntil,
      reason: parsed.data.reason,
    });
    return NextResponse.json({ ok: true, data: { item } });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Action failed';
    const statusCode =
      typeof err === 'object' && err !== null && 'statusCode' in err && typeof (err as { statusCode: unknown }).statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : 400;
    return NextResponse.json({ ok: false, error: message }, { status: statusCode });
  }
}
