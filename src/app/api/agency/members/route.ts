import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import {
  resolveWorkspaceAccess, requireRole, roleAtLeast, createInvitation,
  isValidRole, AccessDeniedError,
} from '@/lib/agency/access';
import { canInviteTeam } from '@/lib/entitlements';
import { getSiteUrl } from '@/lib/site';
import { logActivity } from '@/lib/agent-governance';

const postSchema = z.object({
  workspaceId: z.string().min(1).max(64),
  role: z.enum(['admin', 'manager', 'viewer']),
  email: z.string().email().max(200).optional(),
});

function err(status: number, message: string) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/**
 * Create a one-time invitation (role: admin+, plan-gated, no escalation).
 * Returns a single-use link — no email is sent (pluggable later). The raw
 * token is shown ONCE; only its hash is stored.
 */
export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) return err(401, 'Authentication required');
  const rl = await checkRateLimit(`agency:${userId}`, RATE_LIMITS.agency);
  if (!rl.allowed) return err(429, 'Too many requests');
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return err(400, 'Invalid JSON payload');
  }
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) return err(400, 'Invalid input');
  try {
    const ctx = requireRole(await resolveWorkspaceAccess(userId, parsed.data.workspaceId), 'admin', 'invite members');
    if (!isValidRole(parsed.data.role)) return err(400, 'Invalid role');
    // Privilege errors surface as 403 regardless of billing (checked after).
    if (!roleAtLeast(ctx.role, parsed.data.role)) {
      return err(403, `You cannot invite a ${parsed.data.role} as ${ctx.role}.`);
    }
    const gate = await canInviteTeam(userId);
    if (!gate.ok) {
      return NextResponse.json({ ok: false, error: gate.message, code: gate.code }, { status: 402 });
    }
    const invite = await createInvitation({
      workspaceId: parsed.data.workspaceId,
      role: parsed.data.role,
      email: parsed.data.email ?? null,
      createdById: userId,
      createdByRole: ctx.role,
    });
    await logActivity({
      userId, agent: 'system', action: 'member-invited',
      targetType: 'invitation', targetId: invite.id,
      targetLabel: `${parsed.data.role}${parsed.data.email ? ` · ${parsed.data.email}` : ''}`,
      reason: `Invited by ${ctx.role}; expires ${invite.expiresAt.toISOString().slice(0, 10)}`,
    });
    const url = new URL(req.url);
    // Public link host: honor proxies first (x-forwarded-host), then the
    // request Host, then the canonical site URL. Never trust req.url's
    // origin blindly — standalone servers can report bind addresses.
    const forwardedHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
    const hostHeader = req.headers.get('host')?.trim();
    const proto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim()
      || (forwardedHost ? 'https' : url.protocol.replace(':', '') || 'https');
    const host = forwardedHost || hostHeader || new URL(getSiteUrl()).host;
    const inviteUrl = `${proto}://${host}/invite/${invite.token}`;
    return NextResponse.json({
      ok: true,
      data: {
        id: invite.id,
        // Shown once — the server keeps only the hash.
        inviteUrl,
        expiresAt: invite.expiresAt.toISOString(),
      },
    });
  } catch (e) {
    if (e instanceof AccessDeniedError) return err(e.statusCode, e.message);
    throw e;
  }
}

/** Pending invitations for a workspace (role: admin+). Hashes never leave the server. */
export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) return err(401, 'Authentication required');
  const rl = await checkRateLimit(`agency:${userId}`, RATE_LIMITS.agency);
  if (!rl.allowed) return err(429, 'Too many requests');
  const url = new URL(req.url);
  const workspaceId = url.searchParams.get('workspaceId');
  if (!workspaceId) return err(400, 'workspaceId query required');
  try {
    requireRole(await resolveWorkspaceAccess(userId, workspaceId), 'admin', 'view invitations');
    const invites = await prisma.invitation.findMany({
      where: { workspaceId, consumedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, role: true, email: true, expiresAt: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return NextResponse.json({ ok: true, data: { invitations: invites } });
  } catch (e) {
    if (e instanceof AccessDeniedError) return err(e.statusCode, e.message);
    throw e;
  }
}

