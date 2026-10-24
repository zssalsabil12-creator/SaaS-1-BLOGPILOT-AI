/**
 * Route tenancy helper (Phase 11 §3, §10). One call gives a route everything:
 * effective owner, caller role, and — for non-owners — the exact site set
 * they may touch. Personal (non-workspace) usage resolves to owner semantics
 * with zero behavior change.
 */

import { getCurrentUserId } from '@/lib/auth';
import { resolveAccess, requireRole, AccessDeniedError, type AccessContext, type WorkspaceRole } from './access';
import prisma from '@/lib/prisma';

export class AuthRequiredError extends Error {
  statusCode = 401;
  constructor() {
    super('Authentication required');
    this.name = 'AuthRequiredError';
  }
}

export interface RouteScope extends AccessContext {
  /** Null for owners (unconstrained); workspace site ids for members. */
  memberSiteIds: string[] | null;
}

/**
 * Authorize a request against an optional site, enforcing a minimum role.
 * - No session → 401.
 * - Unknown/foreign site → 403 ('Site not found', no existence leak).
 * - Role below minimum → 403.
 */
export async function authorizeSite(
  req: Request,
  siteId: string | null | undefined,
  minimum: WorkspaceRole = 'viewer',
): Promise<RouteScope> {
  const viewerId = getCurrentUserId(req);
  if (!viewerId) throw new AuthRequiredError();
  const ctx = await resolveAccess(viewerId, siteId ?? null);
  requireRole(ctx, minimum, 'perform this action');
  if (ctx.role === 'owner' || !ctx.workspaceId) {
    return { ...ctx, memberSiteIds: null };
  }
  const sites = await prisma.connectedSite.findMany({
    where: { userId: ctx.ownerId, workspaceId: ctx.workspaceId },
    select: { id: true },
    take: 500,
  });
  return { ...ctx, memberSiteIds: sites.map((s) => s.id) };
}

/** Owner id to use in queries (effective tenancy). */
export function ownerOf(scope: RouteScope): string {
  return scope.ownerId;
}

/**
 * Site ids of workspaces where the caller is a non-owner member.
 * Used to widen unscoped list queries so members see workspace work by
 * default ("All sites"), while personal rows of other owners stay hidden
 * (every id here belongs to a workspace the caller joined).
 */
export async function memberWorkspaceSiteIds(viewerId: string): Promise<string[]> {
  const memberships = await prisma.membership.findMany({
    where: { userId: viewerId },
    select: { workspaceId: true, workspace: { select: { ownerId: true } } },
    take: 20,
  });
  const otherWorkspaceIds = memberships
    .filter((m) => m.workspace.ownerId !== viewerId)
    .map((m) => m.workspaceId);
  if (otherWorkspaceIds.length === 0) return [];
  const sites = await prisma.connectedSite.findMany({
    where: { workspaceId: { in: otherWorkspaceIds } },
    select: { id: true },
    take: 500,
  });
  return sites.map((s) => s.id);
}

/**
 * Authorize access to one opportunity (read or lifecycle mutate). Resolves
 * tenancy through the opportunity's site the same way articles do.
 */
export async function authorizeOpportunity(
  req: Request,
  opportunityId: string,
  minimum: WorkspaceRole = 'viewer',
): Promise<{ scope: RouteScope; opportunity: { id: string; siteId: string | null; userId: string } }> {
  const viewerId = getCurrentUserId(req);
  if (!viewerId) throw new AuthRequiredError();
  const stub = await prisma.growthOpportunity.findUnique({
    where: { id: opportunityId },
    select: { id: true, siteId: true, userId: true },
  });
  if (!stub) {
    throw new AccessDeniedError('Opportunity not found');
  }
  const scope = await authorizeSite(req, stub.siteId, minimum);
  if (stub.userId !== scope.ownerId) {
    throw new AccessDeniedError('Opportunity not found');
  }
  return { scope, opportunity: stub };
}

/**
 * Authorize access to one article (read or mutate). Reads the article's
 * site, resolves tenancy through it, and verifies the row belongs to the
 * effective owner — members can never reach personal rows, owners keep
 * legacy behavior. Throws AuthRequiredError / AccessDeniedError.
 */
export async function authorizeArticle(
  req: Request,
  articleId: string,
  minimum: WorkspaceRole = 'viewer',
): Promise<{ scope: RouteScope; article: { id: string; siteId: string | null; userId: string } }> {
  const viewerId = getCurrentUserId(req);
  if (!viewerId) throw new AuthRequiredError();
  const stub = await prisma.article.findUnique({
    where: { id: articleId },
    select: { id: true, siteId: true, userId: true },
  });
  if (!stub) {
    throw new AccessDeniedError('Article not found');
  }
  const scope = await authorizeSite(req, stub.siteId, minimum);
  if (stub.userId !== scope.ownerId) {
    throw new AccessDeniedError('Article not found');
  }
  return { scope, article: stub };
}
