import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { getGscAccessToken, listGscSitemaps } from '@/lib/gsc';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';

const querySchema = z.object({
  siteId: z.string().min(1).max(64),
});

export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }

  const url = new URL(req.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid query parameters', details: parsed.error.flatten() }, { status: 400 });
  }

  const limit = await checkRateLimit(`gsc-sitemaps:${userId}`, { windowMs: 60_000, maxRequests: 20 });
  if (!limit.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests — try again in a minute.' }, { status: 429 });
  }

  const site = await prisma.connectedSite.findFirst({
    where: { id: parsed.data.siteId, userId },
    select: { id: true, name: true, url: true, gscProperty: true },
  });
  if (!site) {
    return NextResponse.json({ ok: false, error: 'Site not found' }, { status: 404 });
  }
  if (!site.gscProperty) {
    return NextResponse.json({ ok: false, error: 'This site is not linked to a Search Console property yet.' }, { status: 409 });
  }

  const access = await getGscAccessToken(userId);
  if (!access.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: access.reason === 'needs_reconnect' ? 'Reconnect your Google account with Search Console access.' : 'Connect your Google account first.',
        code: access.reason,
      },
      { status: 409 },
    );
  }

  try {
    const sitemaps = await listGscSitemaps(access.accessToken, site.gscProperty);
    return NextResponse.json({ ok: true, data: { site: { id: site.id, name: site.name, url: site.url }, sitemaps } });
  } catch (error) {
    console.error('GSC sitemaps error:', error);
    return NextResponse.json({ ok: false, error: getErrorMessage(error, 'Sitemaps request failed') }, { status: 502 });
  }
}
