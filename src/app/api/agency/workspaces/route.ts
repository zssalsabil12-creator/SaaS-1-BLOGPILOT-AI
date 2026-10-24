import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { canUseAgencyMode } from '@/lib/entitlements';
import { listMyWorkspaces } from '@/lib/agency/access';
import { FLAGS } from '@/lib/flags';
import { logActivity } from '@/lib/agent-governance';

const postSchema = z.object({
  name: z.string().min(2).max(80),
  brandName: z.string().max(80).optional(),
});

const MAX_WORKSPACES_PER_USER = 5;

/** List my workspaces (owned + member). Personal users get []. */
export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`agency:${userId}`, RATE_LIMITS.agency);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  if (!FLAGS.agencyMode) {
    return NextResponse.json({ ok: true, data: { workspaces: [] } });
  }
  const workspaces = await listMyWorkspaces(userId);
  return NextResponse.json({ ok: true, data: { workspaces } });
}

/** Create a workspace (agency plan, bounded count). */
export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`agency:${userId}`, RATE_LIMITS.agency);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  if (!FLAGS.agencyMode) {
    return NextResponse.json({ ok: false, error: 'Agency mode is disabled' }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
  }
  const gate = await canUseAgencyMode(userId);
  if (!gate.ok) {
    return NextResponse.json({ ok: false, error: gate.message, code: gate.code }, { status: 402 });
  }
  const owned = await prisma.workspace.count({ where: { ownerId: userId } });
  if (owned >= MAX_WORKSPACES_PER_USER) {
    return NextResponse.json({ ok: false, error: `Up to ${MAX_WORKSPACES_PER_USER} workspaces per account.` }, { status: 402 });
  }
  const ws = await prisma.workspace.create({
    data: { ownerId: userId, name: parsed.data.name.trim(), brandName: parsed.data.brandName?.trim() || null },
    select: { id: true, name: true, brandName: true, createdAt: true },
  });
  await logActivity({
    userId, agent: 'system', action: 'workspace-created',
    targetType: 'workspace', targetId: ws.id, targetLabel: ws.name,
    reason: 'Agency workspace created',
  });
  return NextResponse.json({ ok: true, data: { workspace: ws } });
}

