import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/admin-auth';

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if ('response' in auth) return auth.response;

  try {
    const [users, articles, sites, aiUsage, subscriptions, revenue, recentUsers] = await Promise.all([
      prisma.user.count(),
      prisma.article.count(),
      prisma.connectedSite.count(),
      prisma.aiUsage.aggregate({ _sum: { creditsCharged: true, outputChars: true }, _count: { id: true } }),
      prisma.subscription.groupBy({ by: ['plan'], _count: { _all: true } }),
      prisma.revenueEvent.aggregate({ _sum: { amountCents: true }, _count: { id: true } }),
      prisma.user.findMany({
        orderBy: { createdAt: 'desc' },
        take: 8,
        select: { id: true, email: true, name: true, role: true, credits: true, createdAt: true, subscription: { select: { plan: true, status: true } } },
      }),
    ]);

    return NextResponse.json({
      ok: true,
      data: {
        users,
        articles,
        sites,
        ai: { operations: aiUsage._count.id, creditsCharged: aiUsage._sum.creditsCharged ?? 0, outputChars: aiUsage._sum.outputChars ?? 0 },
        subscriptions: subscriptions.map((row) => ({ plan: row.plan, count: row._count._all })),
        revenue: { events: revenue._count.id, amountCents: revenue._sum.amountCents ?? 0 },
        recentUsers,
      },
    });
  } catch (error) {
    console.error('Admin overview error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to load admin overview' }, { status: 500 });
  }
}
