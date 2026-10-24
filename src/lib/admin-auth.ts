import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUser, type AuthUser } from '@/lib/auth';

export async function requireAdmin(req: Request): Promise<{ user: AuthUser } | { response: NextResponse }> {
  const user = await getCurrentUser(req);
  if (!user) {
    return { response: NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 }) };
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { role: true },
  });

  if (dbUser?.role !== 'admin') {
    return { response: NextResponse.json({ ok: false, error: 'Admin access required' }, { status: 403 }) };
  }

  return { user };
}
