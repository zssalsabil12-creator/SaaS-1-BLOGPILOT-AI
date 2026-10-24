import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { resolveWorkspaceAccess, requireRole, AccessDeniedError } from '@/lib/agency/access';
import { logActivity } from '@/lib/agent-governance';

const listSchema = z.object({ workspaceId: z.string().min(1).max(64) });
const postSchema = z.object({
  workspaceId: z.string().min(1).max(64),
  name: z.string().min(2).max(80),
  notes: z.string().max(500).optional(),
});

const MAX_CLIENTS_PER_WORKSPACE = 50;

function err(status: number, message: string) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/** List clients of a workspace (role: viewer+). */
export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) return err(401, 'Authentication required');
  const rl = await checkRateLimit(`agency:${userId}`, RATE_LIMITS.agency);
  if (!rl.allowed) return err(429, 'Too many requests');
  const url = new URL(req.url);
  const parsed = listSchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) return err(400, 'Invalid query');
  try {
    await resolveWorkspaceAccess(userId, parsed.data.workspaceId);
    const clients = await prisma.client.findMany({
      where: { workspaceId: parsed.data.workspaceId },
      select: {
        id: true, name: true, notes: true, createdAt: true,
        sites: { select: { id: true, name: true, url: true, isActive: true } },
      },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
    return NextResponse.json({ ok: true, data: { clients } });
  } catch (e) {
    if (e instanceof AccessDeniedError) return err(e.statusCode, e.message);
    throw e;
  }
}

/** Create a client (role: admin+). */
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
    const ctx = requireRole(await resolveWorkspaceAccess(userId, parsed.data.workspaceId), 'admin', 'manage clients');
    const count = await prisma.client.count({ where: { workspaceId: parsed.data.workspaceId } });
    if (count >= MAX_CLIENTS_PER_WORKSPACE) {
      return err(402, `Up to ${MAX_CLIENTS_PER_WORKSPACE} clients per workspace.`);
    }
    const client = await prisma.client.create({
      data: {
        workspaceId: parsed.data.workspaceId,
        name: parsed.data.name.trim(),
        notes: parsed.data.notes?.trim() || null,
      },
      select: { id: true, name: true, notes: true, createdAt: true },
    });
    await logActivity({
      userId, agent: 'system', action: 'client-created',
      targetType: 'client', targetId: client.id, targetLabel: client.name,
      reason: `Created by ${ctx.role}`,
    });
    return NextResponse.json({ ok: true, data: { client } });
  } catch (e) {
    if (e instanceof AccessDeniedError) return err(e.statusCode, e.message);
    throw e;
  }
}

