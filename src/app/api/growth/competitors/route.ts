import { NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { listCompetitors, createCompetitor } from '@/lib/competitors/service';
import { getErrorStatus } from '@/lib/catch-unknown';

function denied(e: any) {
  const code = getErrorStatus(e) === 401 ? 401 : 403;
  return NextResponse.json({ ok: false, error: e?.message || 'Access denied' }, { status: code });
}

const listQuery = z.object({
  siteId: z.string().max(64).optional(),
});

const createBody = z.object({
  domain: z.string().min(3).max(253),
  siteId: z.string().max(64).nullish(),
  name: z.string().max(120).nullish(),
});

export async function GET(req: Request) {
  const url = new URL(req.url);
  const parsed = listQuery.safeParse(Object.fromEntries(url.searchParams.entries()));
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
      const extra = await memberWorkspaceSiteIds(scope.ownerId);
      if (extra.length > 0) memberSiteIds = extra;
    }
  } catch (e) {
    return denied(e);
  }
  const rl = await checkRateLimit(`comp-list:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  try {
    // Members get own rows plus other owners' workspace-site rows.
    const siteFilter = parsed.data.siteId ?? undefined;
    let items = await listCompetitors(userId, siteFilter);
    if (memberSiteIds && !parsed.data.siteId) {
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
        const own = new Set(ids);
        const od = await listCompetitors(owner, undefined);
        for (const c of od as any[]) {
          if (!c.siteId || own.has(c.siteId)) items.push(c);
        }
      }
      const allowed = new Set(memberSiteIds);
      items = items.filter((c: any) => !c.siteId || allowed.has(c.siteId));
    }
    return NextResponse.json({ ok: true, data: { competitors: items } });
  } catch (error) {
    console.error('competitors list error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to load competitors' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }
  const parsed = createBody.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
  }
  let userId: string;
  try {
    const { authorizeSite } = await import('@/lib/agency/route-scope');
    ({ ownerId: userId } = await authorizeSite(req, parsed.data.siteId ?? null, 'manager'));
  } catch (e) {
    return denied(e);
  }
  const rl = await checkRateLimit(`comp-create:${userId}`, RATE_LIMITS.auth);
  try {
    const competitor = await createCompetitor(userId, {
      domain: parsed.data.domain,
      siteId: parsed.data.siteId ?? null,
      name: parsed.data.name ?? undefined,
    });
    return NextResponse.json({ ok: true, data: { competitor } }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to track competitor';
    const statusCode =
      typeof err === 'object' && err !== null && 'statusCode' in err && typeof (err as { statusCode: unknown }).statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : 500;
    return NextResponse.json({ ok: false, error: message }, { status: statusCode });
  }
}
