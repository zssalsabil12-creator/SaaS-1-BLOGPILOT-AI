import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import {
  resolveWorkspaceAccess, requireRole, roleAtLeast,
  isValidRole, AccessDeniedError,
} from '@/lib/agency/access';
import { logActivity } from '@/lib/agent-governance';

const patchSchema = z.object({ role: z.enum(['admin', 'manager', 'viewer']) });

function err(status: number, message: string) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

async function memberWorkspace(memberId: string) {
  return prisma.membership.findUnique({
    where: { id: memberId },
    select: { id: true, workspaceId: true, userId: true, role: true, workspace: { select: { ownerId: true } } },
  });
}

/** Change a member's role (role: admin+, never above your own, never the owner). */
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
    const member = await memberWorkspace(id);
    if (!member) return err(404, 'Member not found');
    const ctx = requireRole(await resolveWorkspaceAccess(userId, member.workspaceId), 'admin', 'manage roles');
    if (member.userId === member.workspace.ownerId) {
      return err(400, 'The workspace owner role cannot be changed');
    }
    if (!roleAtLeast(ctx.role, parsed.data.role)) {
      return err(403, `You cannot grant ${parsed.data.role} as ${ctx.role}.`);
    }
    if (!isValidRole(parsed.data.role)) return err(400, 'Invalid role');
    await prisma.membership.update({ where: { id }, data: { role: parsed.data.role } });
    await logActivity({
      userId, agent: 'system', action: 'member-role-changed',
      targetType: 'membership', targetId: id, targetLabel: parsed.data.role,
      reason: `Changed by ${ctx.role}`,
    });
    return NextResponse.json({ ok: true, data: { updated: true } });
  } catch (e) {
    if (e instanceof AccessDeniedError) return err(e.statusCode, e.message);
    throw e;
  }
}

/** Remove a member (role: admin+; owner cannot be removed; self-removal = leave). */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = getCurrentUserId(req);
  if (!userId) return err(401, 'Authentication required');
  const rl = await checkRateLimit(`agency:${userId}`, RATE_LIMITS.agency);
  if (!rl.allowed) return err(429, 'Too many requests');
  const { id } = await params;
  try {
    const member = await memberWorkspace(id);
    if (!member) return err(404, 'Member not found');
    const ctx = await resolveWorkspaceAccess(userId, member.workspaceId);
    if (member.userId === member.workspace.ownerId) {
      return err(400, 'The workspace owner cannot be removed');
    }
    const leaving = member.userId === userId;
    // Self-removal (leave) is always allowed; removing others needs admin+.
    if (!leaving) {
      try {
        requireRole(ctx, 'admin', 'remove members');
      } catch (e) {
        if (e instanceof AccessDeniedError) return err(e.statusCode, e.message);
        throw e;
      }
    }
    await prisma.membership.delete({ where: { id } });
    await logActivity({
      userId, agent: 'system', action: member.userId === userId ? 'workspace-left' : 'member-removed',
      targetType: 'membership', targetId: id,
      reason: `By ${ctx.role}`,
    });
    return NextResponse.json({ ok: true, data: { removed: true } });
  } catch (e) {
    if (e instanceof AccessDeniedError) return err(e.statusCode, e.message);
    throw e;
  }
}

