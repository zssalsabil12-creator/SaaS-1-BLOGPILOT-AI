import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/admin-auth';

const updateSchema = z.object({
  role: z.enum(['user', 'admin']).optional(),
  credits: z.number().int().min(0).max(10_000_000).optional(),
});

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if ('response' in auth) return auth.response;
  const url = new URL(req.url);
  const q = url.searchParams.get('q')?.trim() ?? '';
  const page = Math.max(1, Number(url.searchParams.get('page') || '1') || 1);
  const pageSize = 25;
  const where = q ? { OR: [{ email: { contains: q } }, { name: { contains: q } }] } : {};

  try {
    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: { id: true, email: true, name: true, role: true, credits: true, totalCreditsUsed: true, freeCreditsUsed: true, createdAt: true, updatedAt: true, subscription: { select: { plan: true, status: true, currentPeriodEnd: true } } },
      }),
    ]);
    return NextResponse.json({ ok: true, data: { users, total, page, pageSize, pages: Math.max(1, Math.ceil(total / pageSize)) } });
  } catch (error) {
    console.error('Admin users list error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to load users' }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const auth = await requireAdmin(req);
  if ('response' in auth) return auth.response;
  try {
    const body = updateSchema.extend({ id: z.string().min(1) }).parse(await req.json());
    if (body.id === auth.user.id && body.role === 'user') return NextResponse.json({ ok: false, error: 'You cannot remove your own admin role.' }, { status: 400 });
    const data: { role?: 'user' | 'admin'; credits?: number } = {};
    if (body.role) data.role = body.role;
    if (body.credits !== undefined) data.credits = body.credits;
    const user = await prisma.user.update({ where: { id: body.id }, data, select: { id: true, email: true, name: true, role: true, credits: true } });
    return NextResponse.json({ ok: true, data: user });
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ ok: false, error: 'Invalid update data' }, { status: 400 });
    console.error('Admin user update error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to update user' }, { status: 500 });
  }
}
