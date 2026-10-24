import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUser, hashPassword, verifyPassword } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS, getClientIp } from '@/lib/rate-limit';

const accountSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  currentPassword: z.string().min(1).optional(),
  newPassword: z.string().min(8).max(200).optional(),
}).refine((data) => Boolean(data.name) || Boolean(data.newPassword), {
  message: 'No account changes were provided',
});

export async function PATCH(req: Request) {
  const rl = await checkRateLimit(`account-settings:${getClientIp(req)}`, RATE_LIMITS.auth);
  if (!rl.allowed) return NextResponse.json({ ok: false, error: 'Too many attempts. Please try again later.' }, { status: 429 });

  const currentUser = await getCurrentUser(req);
  if (!currentUser) return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });

  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }
  const parsed = accountSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message || 'Invalid account changes' }, { status: 400 });

  const { name, currentPassword, newPassword } = parsed.data;
  if (newPassword && !currentPassword) {
    return NextResponse.json({ ok: false, error: 'Your current password is required to set a new password' }, { status: 400 });
  }

  try {
    const dbUser = await prisma.user.findUnique({ where: { id: currentUser.id } });
    if (!dbUser) return NextResponse.json({ ok: false, error: 'Account not found' }, { status: 404 });

    if (newPassword) {
      if (!dbUser.passwordHash) return NextResponse.json({ ok: false, error: 'This Google account does not have a password. Continue using Google sign-in.' }, { status: 400 });
      if (!verifyPassword(currentPassword!, dbUser.passwordHash)) return NextResponse.json({ ok: false, error: 'Current password is incorrect' }, { status: 400 });
    }

    await prisma.user.update({
      where: { id: dbUser.id },
      data: { ...(name ? { name } : {}), ...(newPassword ? { passwordHash: hashPassword(newPassword) } : {}) },
    });

    const user = await getCurrentUser(req);
    return NextResponse.json({ ok: true, user });
  } catch (error) {
    console.error('Account settings update error:', error);
    return NextResponse.json({ ok: false, error: 'Could not update account settings' }, { status: 500 });
  }
}
