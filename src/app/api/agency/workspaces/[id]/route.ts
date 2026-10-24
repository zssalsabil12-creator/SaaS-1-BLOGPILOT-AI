import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { resolveWorkspaceAccess, requireRole, AccessDeniedError } from '@/lib/agency/access';
import { logActivity } from '@/lib/agent-governance';

const patchSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  brandName: z.string().max(80).nullable().optional(),
  brandLogoUrl: z.string().max(500).nullable().optional(),
  brandAccent: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
});

function err(status: number, message: string) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/** Workspace detail: brand, members, clients (role: viewer+). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = getCurrentUserId(req);
  if (!userId) return err(401, 'Authentication required');
  const rl = await checkRateLimit(`agency:${userId}`, RATE_LIMITS.agency);
  if (!rl.allowed) return err(429, 'Too many requests');
  const { id } = await params;
  try {
    const ctx = await resolveWorkspaceAccess(userId, id);
    const [ws, members, clients, unassigned] = await Promise.all([
      prisma.workspace.findUnique({
        where: { id },
        select: { id: true, name: true, brandName: true, brandLogoUrl: true, brandAccent: true, createdAt: true },
      }),
      prisma.membership.findMany({
        where: { workspaceId: id },
        select: { id: true, userId: true, role: true, createdAt: true, user: { select: { email: true, name: true } } },
        orderBy: { createdAt: 'asc' },
        take: 100,
      }),
      prisma.client.findMany({
        where: { workspaceId: id },
        select: {
          id: true, name: true,
          sites: { select: { id: true, name: true, url: true, isActive: true }, take: 100 },
        },
        orderBy: { createdAt: 'asc' },
        take: 100,
      }),
      // Owner's personal sites available for assignment (never foreign rows).
      prisma.connectedSite.findMany({
        where: { userId: ctx.ownerId, workspaceId: null },
        select: { id: true, name: true, url: true },
        orderBy: { createdAt: 'asc' },
        take: 100,
      }),
    ]);
    if (!ws) return err(404, 'Workspace not found');
    return NextResponse.json({
      ok: true,
      data: {
        workspace: ws,
        myRole: ctx.role,
        // Member emails are workspace-visible by design (team roster); never
        // expose credentials, tokens, or billing here.
        members: members.map((m) => ({ id: m.id, role: m.role, email: m.user.email, name: m.user.name, since: m.createdAt })),
        clients,
        unassignedSites: unassigned,
      },
    });
  } catch (e) {
    if (e instanceof AccessDeniedError) return err(e.statusCode, e.message);
    throw e;
  }
}

/** Update name/brand (role: admin+). Logo must be https (validated, never fetched). */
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
    const ctx = requireRole(await resolveWorkspaceAccess(userId, id), 'admin', 'change workspace settings');
    const { brandLogoUrl, ...rest } = parsed.data;
    if (brandLogoUrl !== undefined && brandLogoUrl !== null) {
      let ok = false;
      try {
        const u = new URL(brandLogoUrl);
        ok = u.protocol === 'https:';
      } catch { ok = false; }
      if (!ok) return err(400, 'Brand logo must be an https URL');
    }
    const updated = await prisma.workspace.update({
      where: { id },
      data: {
        ...(rest.name ? { name: rest.name.trim() } : {}),
        ...(rest.brandName !== undefined ? { brandName: rest.brandName?.trim() || null } : {}),
        ...(brandLogoUrl !== undefined ? { brandLogoUrl: brandLogoUrl || null } : {}),
        ...(rest.brandAccent !== undefined ? { brandAccent: rest.brandAccent } : {}),
      },
      select: { id: true, name: true, brandName: true, brandLogoUrl: true, brandAccent: true },
    });
    await logActivity({
      userId, agent: 'system', action: 'workspace-updated',
      targetType: 'workspace', targetId: id, targetLabel: updated.name,
      reason: `Updated by ${ctx.role}`,
    });
    return NextResponse.json({ ok: true, data: { workspace: updated } });
  } catch (e) {
    if (e instanceof AccessDeniedError) return err(e.statusCode, e.message);
    throw e;
  }
}

/**
 * Delete a workspace (owner only). Clients, memberships, and invitations go
 * with it; SITES AND THEIR DATA ARE PRESERVED (unassigned to personal).
 * Financial records are never touched by workspace deletion — account
 * deletion is the only path that removes revenue history (with warning).
 */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = getCurrentUserId(req);
  if (!userId) return err(401, 'Authentication required');
  const rl = await checkRateLimit(`agency:${userId}`, RATE_LIMITS.agency);
  if (!rl.allowed) return err(429, 'Too many requests');
  const { id } = await params;
  try {
    const ctx = await resolveWorkspaceAccess(userId, id);
    if (ctx.role !== 'owner') {
      return err(403, 'Only the workspace owner can delete it.');
    }
    const [siteCount, clientCount] = await Promise.all([
      prisma.connectedSite.count({ where: { workspaceId: id, userId: ctx.ownerId } }),
      prisma.client.count({ where: { workspaceId: id } }),
    ]);
    await prisma.connectedSite.updateMany({
      where: { workspaceId: id, userId: ctx.ownerId },
      data: { workspaceId: null, clientId: null },
    });
    const removed = await prisma.workspace.delete({ where: { id }, select: { name: true } });
    await logActivity({
      userId, agent: 'system', action: 'workspace-deleted',
      targetType: 'workspace', targetId: id, targetLabel: removed.name,
      reason: `Deleted by owner; ${siteCount} sites preserved as personal, ${clientCount} clients removed`,
    });
    return NextResponse.json({ ok: true, data: { deleted: true, sitesPreserved: siteCount } });
  } catch (e) {
    if (e instanceof AccessDeniedError) return err(e.statusCode, e.message);
    throw e;
  }
}

