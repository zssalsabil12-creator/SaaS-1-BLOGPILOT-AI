import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { resolveWorkspaceAccess, requireRole, AccessDeniedError } from '@/lib/agency/access';
import { logActivity } from '@/lib/agent-governance';

const bodySchema = z.object({ siteId: z.string().min(1).max(64) });

function err(status: number, message: string) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/**
 * Assign a workspace-owner site to a client (role: manager+).
 * The site must belong to the workspace owner's account — members can
 * never pull foreign sites into a workspace (fail closed on mismatch).
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = getCurrentUserId(req);
  if (!userId) return err(401, 'Authentication required');
  const rl = await checkRateLimit(`agency:${userId}`, RATE_LIMITS.agency);
  if (!rl.allowed) return err(429, 'Too many requests');
  const { id: clientId } = await params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return err(400, 'Invalid JSON payload');
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return err(400, 'Invalid input');
  try {
    const client = await prisma.client.findUnique({
      where: { id: clientId },
      select: { id: true, name: true, workspaceId: true, workspace: { select: { ownerId: true } } },
    });
    if (!client) return err(404, 'Client not found');
    const ctx = requireRole(await resolveWorkspaceAccess(userId, client.workspaceId), 'manager', 'assign sites');
    const site = await prisma.connectedSite.findUnique({
      where: { id: parsed.data.siteId },
      select: { id: true, userId: true, name: true },
    });
    if (!site || site.userId !== client.workspace.ownerId) {
      return err(404, 'Site not found');
    }
    await prisma.connectedSite.update({
      where: { id: site.id },
      data: { workspaceId: client.workspaceId, clientId: client.id },
    });
    await logActivity({
      userId, siteId: site.id, agent: 'system', action: 'site-assigned',
      targetType: 'site', targetId: site.id, targetLabel: `${site.name} → ${client.name}`,
      reason: `Assigned by ${ctx.role}`,
    });
    return NextResponse.json({ ok: true, data: { assigned: true } });
  } catch (e) {
    if (e instanceof AccessDeniedError) return err(e.statusCode, e.message);
    throw e;
  }
}

/** Unassign a site from its client (role: manager+). Site + data preserved. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = getCurrentUserId(req);
  if (!userId) return err(401, 'Authentication required');
  const rl = await checkRateLimit(`agency:${userId}`, RATE_LIMITS.agency);
  if (!rl.allowed) return err(429, 'Too many requests');
  const { id: clientId } = await params;
  const url = new URL(req.url);
  const siteId = url.searchParams.get('siteId');
  if (!siteId) return err(400, 'siteId query required');
  try {
    const client = await prisma.client.findUnique({
      where: { id: clientId }, select: { id: true, workspaceId: true },
    });
    if (!client) return err(404, 'Client not found');
    const ctx = requireRole(await resolveWorkspaceAccess(userId, client.workspaceId), 'manager', 'assign sites');
    const site = await prisma.connectedSite.findFirst({
      where: { id: siteId, clientId, userId: ctx.ownerId },
      select: { id: true, name: true },
    });
    if (!site) return err(404, 'Site not found');
    await prisma.connectedSite.update({
      where: { id: site.id },
      data: { clientId: null },
    });
    await logActivity({
      userId, siteId: site.id, agent: 'system', action: 'site-unassigned',
      targetType: 'site', targetId: site.id, targetLabel: site.name,
      reason: `Unassigned by ${ctx.role}`,
    });
    return NextResponse.json({ ok: true, data: { unassigned: true } });
  } catch (e) {
    if (e instanceof AccessDeniedError) return err(e.statusCode, e.message);
    throw e;
  }
}

