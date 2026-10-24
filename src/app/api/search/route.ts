import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';

const querySchema = z.object({ q: z.string().min(2).max(100) });

/**
 * Unified workspace search (Phase 10 §12). Bounded per-entity queries,
 * strictly tenant-isolated. Searches the user's own content only — never
 * billing credentials, never other tenants.
 */
export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`search:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const url = new URL(req.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Type at least 2 characters' }, { status: 400 });
  }
  const q = parsed.data.q.trim();

  const [articles, opps, competitors, campaigns, sites] = await Promise.all([
    prisma.article.findMany({
      where: { userId, OR: [{ title: { contains: q } }, { targetKeyword: { contains: q } }] },
      select: { id: true, title: true, status: true },
      orderBy: { updatedAt: 'desc' },
      take: 5,
    }),
    prisma.growthOpportunity.findMany({
      where: { userId, title: { contains: q }, status: { in: ['NEW', 'SEEN', 'IN_PROGRESS'] } },
      select: { id: true, title: true, category: true },
      orderBy: { priorityScore: 'desc' },
      take: 5,
    }),
    prisma.competitor.findMany({
      where: { userId, domain: { contains: q.toLowerCase() } },
      select: { id: true, domain: true },
      take: 5,
    }),
    prisma.affiliateCampaign.findMany({
      where: { userId, OR: [{ name: { contains: q } }, { productName: { contains: q } }] },
      select: { id: true, name: true, productName: true },
      take: 5,
    }),
    prisma.connectedSite.findMany({
      where: { userId, OR: [{ name: { contains: q } }, { url: { contains: q } }] },
      select: { id: true, name: true, url: true },
      take: 5,
    }),
  ]);

  // Keyword targets are derived from the user's own articles (no new index).
  const keywordRows = await prisma.article.findMany({
    where: { userId, targetKeyword: { contains: q, not: null } },
    select: { targetKeyword: true },
    take: 20,
  });
  const keywords = [...new Set(
    keywordRows.map((r) => r.targetKeyword).filter((k): k is string => !!k),
  )].slice(0, 5);

  return NextResponse.json({
    ok: true,
    data: { articles, opportunities: opps, competitors, campaigns, sites, keywords },
  });
}
