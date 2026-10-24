import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { getGscAccessToken, inspectGscUrl } from '@/lib/gsc';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';

const bodySchema = z.object({
  siteId: z.string().min(1).max(64),
  url: z.string().url().max(2048),
});

export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }

  const limit = await checkRateLimit(`gsc-inspect:${userId}`, { windowMs: 60_000, maxRequests: 20 });
  if (!limit.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests — try again in a minute.' }, { status: 429 });
  }

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 }); }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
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
    const inspection = await inspectGscUrl(access.accessToken, site.gscProperty, parsed.data.url);
    return NextResponse.json({ ok: true, data: { site: { id: site.id, name: site.name }, url: parsed.data.url, inspection } });
  } catch (error) {
    console.error('GSC URL inspection error:', error);
    return NextResponse.json({ ok: false, error: getErrorMessage(error, 'URL Inspection request failed') }, { status: 502 });
  }
}
