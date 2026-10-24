import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { acceptInvitation, AccessDeniedError } from '@/lib/agency/access';
import { logActivity } from '@/lib/agent-governance';

const bodySchema = z.object({ token: z.string().min(10).max(200) });

function err(status: number, message: string) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/** Accept a one-time invitation (must be signed in; token single-use + expiring). */
export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) return err(401, 'Sign in (or create an account) first, then open the invite link again');
  const rl = await checkRateLimit(`agency:${userId}`, RATE_LIMITS.agency);
  if (!rl.allowed) return err(429, 'Too many requests');
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return err(400, 'Invalid JSON payload');
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return err(400, 'Invalid input');
  try {
    const accepted = await acceptInvitation(userId, parsed.data.token);
    await logActivity({
      userId, agent: 'system', action: 'workspace-joined',
      targetType: 'workspace', targetId: accepted.workspaceId,
      reason: `Joined as ${accepted.role} via invitation`,
    });
    return NextResponse.json({ ok: true, data: accepted });
  } catch (e) {
    if (e instanceof AccessDeniedError) return err(403, e.message);
    throw e;
  }
}

