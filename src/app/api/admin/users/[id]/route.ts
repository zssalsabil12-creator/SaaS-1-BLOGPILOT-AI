import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/admin-auth';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin(req);
  if ('response' in auth) return auth.response;
  const { id } = await params;
  try {
    const user = await prisma.user.findUnique({ where: { id }, select: {
      id: true, email: true, name: true, role: true, credits: true, totalCreditsUsed: true, freeCreditsUsed: true,
      preferredLanguage: true, createdAt: true, updatedAt: true,
      subscription: { select: { plan: true, status: true, currentPeriodEnd: true, cancelAtPeriodEnd: true } },
      _count: { select: { articles: true, connectedSites: true, aiUsage: true, revenueEvents: true, affiliateCampaigns: true } },
    }});
    if (!user) return NextResponse.json({ ok: false, error: 'User not found' }, { status: 404 });
    const [ai, revenue] = await Promise.all([
      prisma.aiUsage.aggregate({ where: { userId: id }, _sum: { creditsCharged: true, outputChars: true }, _count: { id: true } }),
      prisma.revenueEvent.aggregate({ where: { userId: id }, _sum: { amountCents: true }, _count: { id: true } }),
    ]);
    return NextResponse.json({ ok: true, data: { ...user, ai: { operations: ai._count.id, creditsCharged: ai._sum.creditsCharged ?? 0, outputChars: ai._sum.outputChars ?? 0 }, revenue: { events: revenue._count.id, amountCents: revenue._sum.amountCents ?? 0 } } });
  } catch (error) {
    console.error('Admin user detail error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to load user' }, { status: 500 });
  }
}
