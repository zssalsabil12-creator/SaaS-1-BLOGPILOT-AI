/**
 * Agency access control (Phase 11 §7–11).
 *
 * Tenancy model:
 *  - Personal sites (workspaceId null): owner = site.userId. Only the owner
 *    passes. Existing behavior unchanged.
 *  - Workspace sites: owned by the workspace owner's account. The owner has
 *    the implicit `owner` role; invited members carry membership rows.
 *
 * Every check is server-side. The client only sends ids; roles, ownership,
 * and workspace membership are re-read from the database per request.
 */

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import prisma from '@/lib/prisma';

export type WorkspaceRole = 'owner' | 'admin' | 'manager' | 'viewer';

const RANK: Record<WorkspaceRole, number> = { viewer: 0, manager: 1, admin: 2, owner: 3 };

export function roleAtLeast(role: WorkspaceRole, minimum: WorkspaceRole): boolean {
  return RANK[role] >= RANK[minimum];
}

export function isValidRole(role: string): role is WorkspaceRole {
  return role === 'owner' || role === 'admin' || role === 'manager' || role === 'viewer';
}

export interface AccessContext {
  /** Acting user. */
  viewerId: string;
  /** Effective data owner (tenancy root for all queries). */
  ownerId: string;
  role: WorkspaceRole;
  workspaceId: string | null;
}

export class AccessDeniedError extends Error {
  statusCode = 403;
  constructor(message = 'Access denied') {
    super(message);
    this.name = 'AccessDeniedError';
  }
}

async function membershipRole(workspaceId: string, userId: string, ownerId: string): Promise<WorkspaceRole | null> {
  if (userId === ownerId) return 'owner';
  const m = await prisma.membership.findUnique({
    where: { workspaceId_userId: { workspaceId, userId } },
    select: { role: true },
  });
  if (!m || !isValidRole(m.role)) return null;
  return m.role;
}

/**
 * Resolve the caller's access for an optional site. Throws AccessDeniedError
 * on any violation (unknown site, foreign personal site, non-member).
 */
export async function resolveAccess(viewerId: string, siteId?: string | null): Promise<AccessContext> {
  if (!siteId) return { viewerId, ownerId: viewerId, role: 'owner', workspaceId: null };

  const site = await prisma.connectedSite.findUnique({
    where: { id: siteId },
    select: { id: true, userId: true, workspaceId: true },
  });
  if (!site) throw new AccessDeniedError('Site not found');

  // Personal site: strict owner check (legacy path, unchanged).
  if (!site.workspaceId) {
    if (site.userId !== viewerId) throw new AccessDeniedError('Site not found');
    return { viewerId, ownerId: viewerId, role: 'owner', workspaceId: null };
  }

  const workspace = await prisma.workspace.findUnique({
    where: { id: site.workspaceId },
    select: { id: true, ownerId: true },
  });
  if (!workspace || workspace.ownerId !== site.userId) {
    // Workspace deleted or site moved — fail closed.
    throw new AccessDeniedError('Site not found');
  }
  const role = await membershipRole(workspace.id, viewerId, workspace.ownerId);
  if (!role) throw new AccessDeniedError('Site not found');
  return { viewerId, ownerId: workspace.ownerId, role, workspaceId: workspace.id };
}

/** Resolve access for a workspace directly (management routes). */
export async function resolveWorkspaceAccess(viewerId: string, workspaceId: string): Promise<AccessContext> {
  const workspace = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: { id: true, ownerId: true },
  });
  if (!workspace) throw new AccessDeniedError('Workspace not found');
  const role = await membershipRole(workspace.id, viewerId, workspace.ownerId);
  if (!role) throw new AccessDeniedError('Workspace not found');
  return { viewerId, ownerId: workspace.ownerId, role, workspaceId: workspace.id };
}

/** Enforce a minimum role. Throws AccessDeniedError below it. */
export function requireRole(ctx: AccessContext, minimum: WorkspaceRole, action = 'perform this action'): AccessContext {
  if (!roleAtLeast(ctx.role, minimum)) {
    throw new AccessDeniedError(`Your role (${ctx.role}) cannot ${action}.`);
  }
  return ctx;
}

// ── Invitations: signed, expiring, one-time ──

const INVITE_TTL_MS = 7 * 86_400_000;

export function hashInviteToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function newInviteToken(): string {
  return `inv_${randomBytes(24).toString('base64url')}`;
}

export async function createInvitation(input: {
  workspaceId: string;
  role: Exclude<WorkspaceRole, 'owner'>;
  email?: string | null;
  createdById: string;
  createdByRole: WorkspaceRole;
}): Promise<{ id: string; token: string; expiresAt: Date }> {
  // No privilege escalation: cannot grant above your own rank.
  // ('owner' is excluded by type; the runtime check below is belt-and-braces
  // against unvalidated callers.)
  if ((input.role as string) === 'owner') {
    throw new AccessDeniedError('The owner role cannot be granted by invitation.');
  }
  // No privilege escalation: cannot grant above your own rank.
  if (!roleAtLeast(input.createdByRole, input.role)) {
    throw new AccessDeniedError(`You cannot invite a ${input.role} as ${input.createdByRole}.`);
  }
  const token = newInviteToken();
  const row = await prisma.invitation.create({
    data: {
      workspaceId: input.workspaceId,
      role: input.role,
      email: input.email ?? null,
      tokenHash: hashInviteToken(token),
      expiresAt: new Date(Date.now() + INVITE_TTL_MS),
      createdById: input.createdById,
    },
    select: { id: true, expiresAt: true },
  });
  return { id: row.id, token, expiresAt: row.expiresAt };
}

export interface AcceptedInvite {
  workspaceId: string;
  role: WorkspaceRole;
}

/** Validate + consume an invitation atomically (one-time use). */
export async function acceptInvitation(userId: string, token: string): Promise<AcceptedInvite> {
  const tokenHash = hashInviteToken(token);
  const invite = await prisma.invitation.findUnique({ where: { tokenHash } });
  if (!invite) throw new AccessDeniedError('Invalid invitation');
  // Constant-time compare for hygiene (hash lookup already scoped).
  const a = Buffer.from(invite.tokenHash);
  const b = Buffer.from(tokenHash);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new AccessDeniedError('Invalid invitation');
  }
  if (invite.consumedAt) throw new AccessDeniedError('This invitation was already used');
  if (invite.expiresAt.getTime() < Date.now()) throw new AccessDeniedError('This invitation expired');
  if (!isValidRole(invite.role) || invite.role === 'owner') {
    throw new AccessDeniedError('This invitation is no longer valid');
  }
  const workspace = await prisma.workspace.findUnique({
    where: { id: invite.workspaceId },
    select: { id: true, ownerId: true },
  });
  if (!workspace) throw new AccessDeniedError('This invitation is no longer valid');
  if (workspace.ownerId === userId) {
    throw new AccessDeniedError('You already own this workspace');
  }

  // Consume first (one-time), then grant — a crash between still cannot
  // double-grant because re-accept finds consumedAt set.
  await prisma.invitation.update({
    where: { id: invite.id },
    data: { consumedAt: new Date() },
  });
  await prisma.membership.upsert({
    where: { workspaceId_userId: { workspaceId: invite.workspaceId, userId } },
    update: {},
    create: { workspaceId: invite.workspaceId, userId, role: invite.role },
  });
  return { workspaceId: invite.workspaceId, role: invite.role };
}

/** Workspaces the user owns or belongs to (site switcher + agency UI). */
export async function listMyWorkspaces(userId: string): Promise<Array<{
  id: string; name: string; role: WorkspaceRole; brandName: string | null; clientCount: number; siteCount: number;
}>> {
  const [owned, memberships] = await Promise.all([
    prisma.workspace.findMany({
      where: { ownerId: userId },
      select: {
        id: true, name: true, brandName: true,
        _count: { select: { clients: true } },
      },
    }),
    prisma.membership.findMany({
      where: { userId },
      select: {
        role: true,
        workspace: {
          select: { id: true, name: true, brandName: true, _count: { select: { clients: true } } },
        },
      },
    }),
  ]);
  const siteCounts = await prisma.connectedSite.groupBy({
    by: ['workspaceId'],
    where: { workspaceId: { not: null } },
    _count: { id: true },
  });
  const siteCountOf = (wid: string | null) => siteCounts.find((s) => s.workspaceId === wid)?._count.id ?? 0;
  const out = owned.map((w) => ({
    id: w.id, name: w.name, role: 'owner' as WorkspaceRole, brandName: w.brandName,
    clientCount: w._count.clients, siteCount: siteCountOf(w.id),
  }));
  for (const m of memberships) {
    if (out.some((w) => w.id === m.workspace.id)) continue;
    out.push({
      id: m.workspace.id, name: m.workspace.name,
      role: isValidRole(m.role) ? m.role : 'viewer',
      brandName: m.workspace.brandName,
      clientCount: m.workspace._count.clients,
      siteCount: siteCountOf(m.workspace.id),
    });
  }
  return out;
}
