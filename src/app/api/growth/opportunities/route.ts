import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';
import {
  listOpportunities,
  type OpportunityListStatus,
  type OpportunitySort,
} from '@/lib/growth/opportunity-store';

const querySchema = z.object({
  siteId: z.string().max(64).optional(),
  status: z.enum(['active', 'all', 'NEW', 'SEEN', 'SNOOZED', 'IN_PROGRESS', 'COMPLETED', 'DISMISSED', 'EXPIRED']).optional().default('active'),
  category: z.enum(['all', 'seo', 'content', 'monetization', 'competitor', 'ai-visibility', 'technical', 'recovery']).optional().default('all'),
  sort: z.enum(['priority', 'impact', 'newest', 'effort']).optional().default('priority'),
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
  offset: z.coerce.number().int().min(0).max(10000).optional().default(0),
});

export async function GET(req: Request) {
  const url = new URL(req.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid query' }, { status: 400 });
  }
  let userId: string;
  let memberSiteIds: string[] | null = null;
  try {
    const { authorizeSite, memberWorkspaceSiteIds } = await import('@/lib/agency/route-scope');
    const scope = await authorizeSite(req, parsed.data.siteId ?? null, 'viewer');
    userId = scope.ownerId;
    memberSiteIds = scope.memberSiteIds;
    if (!parsed.data.siteId && !memberSiteIds) {
      // No explicit site: members also see workspace sites ("All sites").
      const extra = await memberWorkspaceSiteIds(scope.ownerId);
      if (extra.length > 0) memberSiteIds = extra;
    }
  } catch (e) {
    const code = getErrorStatus(e) === 401 ? 401 : 403;
    return NextResponse.json({ ok: false, error: getErrorMessage(e, 'Access denied') }, { status: code });
  }
  const rl = await checkRateLimit(`growth-opps:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  try {
    const q = parsed.data;
    const data = await listOpportunities(userId, {
      siteId: q.siteId ?? undefined,
      status: q.status as OpportunityListStatus,
      category: q.category === 'all' ? 'all' : q.category,
      sort: q.sort as OpportunitySort,
      limit: q.limit,
      offset: q.offset,
    });
    if (memberSiteIds && !q.siteId) {
      // Members: own rows plus other owners' workspace-site rows (never
      // their personal/global rows). Merged best-effort across tenancies.
      const allowed = new Set(memberSiteIds);
      data.items = data.items.filter((o: any) => !o.siteId || allowed.has(o.siteId));
      const { default: prisma } = await import('@/lib/prisma');
      const extraSites = await prisma.connectedSite.findMany({
        where: { id: { in: memberSiteIds } },
        select: { id: true, userId: true },
        take: 500,
      });
      const byOwner = new Map<string, string[]>();
      for (const s of extraSites) {
        if (s.userId === userId) continue;
        const list = byOwner.get(s.userId) ?? [];
        list.push(s.id);
        byOwner.set(s.userId, list);
      }
      for (const [owner, ids] of [...byOwner.entries()].slice(0, 5)) {
        const od = await listOpportunities(owner, {
          status: q.status as OpportunityListStatus,
          category: q.category === 'all' ? 'all' : q.category,
          sort: q.sort as OpportunitySort,
          limit: q.limit,
          offset: 0,
        });
        const own = new Set(ids);
        for (const item of od.items as any[]) {
          if (item.siteId && own.has(item.siteId)) data.items.push(item);
        }
        data.total += od.total;
      }
      // Re-apply requested ordering after the merge (mirrors the store:
      // impact desc, newest first, otherwise priorityScore desc).
      const sorters: Record<string, (a: any, b: any) => number> = {
        impact: (a, b) => b.impact - a.impact,
        newest: (a, b) => +new Date(b.detectedAt) - +new Date(a.detectedAt),
        priority: (a, b) => b.priorityScore - a.priorityScore,
        effort: (a, b) => b.priorityScore - a.priorityScore,
      };
      data.items.sort(sorters[q.sort] ?? sorters.priority);
      data.items = data.items.slice(0, q.limit);
    }
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    console.error('growth opportunities error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to load growth opportunities' }, { status: 500 });
  }
}
