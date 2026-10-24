import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { updateCompetitor, deleteCompetitor } from '@/lib/competitors/service';

const patchBody = z.object({
  name: z.string().max(120).nullish(),
  enabled: z.boolean().optional(),
}).refine((v) => v.name !== undefined || v.enabled !== undefined, {
  message: 'Provide name and/or enabled.',
});

function routeError(err: unknown, fallback: string) {
  const message = err instanceof Error ? err.message : fallback;
  const statusCode =
    typeof err === 'object' && err !== null && 'statusCode' in err && typeof (err as { statusCode: unknown }).statusCode === 'number'
      ? (err as { statusCode: number }).statusCode
      : 500;
  return NextResponse.json({ ok: false, error: message }, { status: statusCode });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`comp-patch:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const { id } = await params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }
  const parsed = patchBody.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
  }
  try {
    const competitor = await updateCompetitor(userId, id, {
      ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
      ...(parsed.data.enabled !== undefined ? { enabled: parsed.data.enabled } : {}),
    });
    return NextResponse.json({ ok: true, data: { competitor } });
  } catch (err) {
    console.error('competitor patch error:', err);
    return routeError(err, 'Unable to update competitor');
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`comp-delete:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const { id } = await params;
  try {
    await deleteCompetitor(userId, id);
    return NextResponse.json({ ok: true, data: { deleted: true } });
  } catch (err) {
    console.error('competitor delete error:', err);
    return routeError(err, 'Unable to delete competitor');
  }
}
