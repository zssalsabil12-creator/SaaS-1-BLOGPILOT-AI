import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { INSIGHT_STALE_DAYS } from '@/lib/competitors/collect';

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
  offset: z.coerce.number().int().min(0).max(1000).optional().default(0),
});

function freshness(capturedAt: Date, now: number): { ageDays: number; stale: boolean } {
  const ageDays = Math.floor((now - capturedAt.getTime()) / 86_400_000);
  return { ageDays, stale: ageDays > INSIGHT_STALE_DAYS };
}

/** Stored evidence per keyword: positions, movement, structure, freshness. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`comp-insights:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const { id } = await params;
  const competitor = await prisma.competitor.findFirst({ where: { id, userId } });
  if (!competitor) {
    return NextResponse.json({ ok: false, error: 'Competitor not found' }, { status: 404 });
  }
  const url = new URL(req.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid query' }, { status: 400 });
  }
  try {
    const now = Date.now();
    const [rows, total] = await Promise.all([
      prisma.competitorInsight.findMany({
        where: { userId, competitorId: id },
        orderBy: [{ position: 'asc' }, { capturedAt: 'desc' }],
        take: parsed.data.limit,
        skip: parsed.data.offset,
      }),
      prisma.competitorInsight.count({ where: { userId, competitorId: id } }),
    ]);
    return NextResponse.json({
      ok: true,
      data: {
        competitor: { id: competitor.id, domain: competitor.domain, name: competitor.name },
        total,
        insights: rows.map((r) => ({
          id: r.id,
          keyword: r.keyword,
          competitorUrl: r.competitorUrl,
          position: r.position,
          userPosition: r.userPosition,
          title: r.title,
          headings: Array.isArray(r.headings) ? r.headings : [],
          wordCount: r.wordCount,
          hasFaq: r.hasFaq,
          hasTable: r.hasTable,
          hasComparison: r.hasComparison,
          hasPricing: r.hasPricing,
          hasCta: r.hasCta,
          commercialIntent: r.commercialIntent,
          source: r.source,
          capturedAt: r.capturedAt.toISOString(),
          previousPosition: r.previousPosition,
          previousCapturedAt: r.previousCapturedAt ? r.previousCapturedAt.toISOString() : null,
          movement:
            r.previousPosition !== null && r.position !== null
              ? r.previousPosition - r.position
              : null,
          evidence: (r.evidenceJson ?? {}) as Record<string, unknown>,
          ...freshness(r.capturedAt, now),
        })),
      },
    });
  } catch (error) {
    console.error('competitor insights error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to load insights' }, { status: 500 });
  }
}
