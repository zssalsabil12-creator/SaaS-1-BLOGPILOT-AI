import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { resolveWorkspaceAccess, requireRole, AccessDeniedError } from '@/lib/agency/access';
import { logActivity } from '@/lib/agent-governance';

const patchSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  notes: z.string().max(500).nullable().optional(),
});

function err(status: number, message: string) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

async function clientWorkspace(clientId: string): Promise<string | null> {
  const c = await prisma.client.findUnique({ where: { id: clientId }, select: { workspaceId: true } });
  return c?.workspaceId ?? null;
}

/** Rename / re-note a client (role: admin+). */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = getCurrentUserId(req);
  if (!userId) return err(401, 'Authentication required');
  const rl = await checkRateLimit(`agency:${userId}`, RATE_LIMITS.agency);
  if (!rl.allowed) return err(429, 'Too many requests');
  const { id } = await params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return err(400, 'Invalid JSON payload');
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return err(400, 'Invalid input');
  try {
    const wid = await clientWorkspace(id);
    if (!wid) return err(404, 'Client not found');
    const ctx = requireRole(await resolveWorkspaceAccess(userId, wid), 'admin', 'manage clients');
    const updated = await prisma.client.update({
      where: { id },
      data: {
        ...(parsed.data.name ? { name: parsed.data.name.trim() } : {}),
        ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes?.trim() || null } : {}),
      },
      select: { id: true, name: true, notes: true },
    });
    await logActivity({
      userId, agent: 'system', action: 'client-updated',
      targetType: 'client', targetId: id, targetLabel: updated.name,
      reason: `Updated by ${ctx.role}`,
    });
    return NextResponse.json({ ok: true, data: { client: updated } });
  } catch (e) {
    if (e instanceof AccessDeniedError) return err(e.statusCode, e.message);
    throw e;
  }
}

/** Delete a client (role: admin+). Sites are unassigned, never deleted. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = getCurrentUserId(req);
  if (!userId) return err(401, 'Authentication required');
  const rl = await checkRateLimit(`agency:${userId}`, RATE_LIMITS.agency);
  if (!rl.allowed) return err(429, 'Too many requests');
  const { id } = await params;
  try {
    const wid = await clientWorkspace(id);
    if (!wid) return err(404, 'Client not found');
    const ctx = requireRole(await resolveWorkspaceAccess(userId, wid), 'admin', 'manage clients');
    await prisma.connectedSite.updateMany({ where: { clientId: id }, data: { clientId: null } });
    const removed = await prisma.client.delete({ where: { id }, select: { name: true } });
    await logActivity({
      userId, agent: 'system', action: 'client-deleted',
      targetType: 'client', targetId: id, targetLabel: removed.name,
      reason: `Deleted by ${ctx.role}; sites unassigned, content preserved`,
    });
    return NextResponse.json({ ok: true, data: { deleted: true } });
  } catch (e) {
    if (e instanceof AccessDeniedError) return err(e.statusCode, e.message);
    throw e;
  }
}

