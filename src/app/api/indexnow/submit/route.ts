import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getSiteUrl } from '@/lib/site';
import { filterIndexNowUrls, getIndexNowKey, isValidIndexNowKey } from '@/lib/indexnow';
import { checkRateLimit } from '@/lib/rate-limit';
import sitemap from '@/app/sitemap';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.union([
  z.object({ urls: z.array(z.string().url()).min(1).max(10_000) }),
  z.object({ source: z.literal('sitemap') }),
]);

function getCronSecret(): string | null {
  const secret = process.env.CRON_SECRET?.trim();
  return secret && secret.length >= 16 ? secret : null;
}

/**
 * Server-to-server IndexNow submission. The key is never returned to callers;
 * only canonical public HTTPS URLs on the configured site origin are sent.
 */
export async function POST(req: Request) {
  const secret = getCronSecret();
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: 'IndexNow submission is not configured (CRON_SECRET missing).' },
      { status: 503 },
    );
  }

  if (req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
  }

  const key = getIndexNowKey();
  if (!isValidIndexNowKey(key)) {
    return NextResponse.json(
      { ok: false, error: 'The built-in IndexNow key is invalid. Set a valid INDEXNOW_KEY override in the server environment.' },
      { status: 503 },
    );
  }

  const rateLimit = await checkRateLimit('indexnow-submit', {
    windowMs: 60 * 60 * 1000,
    maxRequests: 20,
    failClosed: true,
    databaseBacked: true,
  });
  if (!rateLimit.allowed) {
    return NextResponse.json({ ok: false, error: 'IndexNow submissions are rate limited.' }, { status: 429 });
  }

  const contentLengthHeader = req.headers.get('content-length');
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (!Number.isFinite(contentLength) || contentLength < 0 || contentLength > 2_000_000) {
      return NextResponse.json({ ok: false, error: 'Request body is too large.' }, { status: 413 });
    }
  }

  let rawBody: string;
  try {
    rawBody = await req.text();
  } catch {
    return NextResponse.json({ ok: false, error: 'Unable to read request body.' }, { status: 400 });
  }
  if (Buffer.byteLength(rawBody, 'utf8') > 2_000_000) {
    return NextResponse.json({ ok: false, error: 'Request body is too large.' }, { status: 413 });
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: false, error: 'Request body must be valid JSON.' }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(parsedBody);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'Provide either { urls: [...] } or { source: \'sitemap\' }.' },
      { status: 400 },
    );
  }

  let siteOrigin: string;
  try {
    siteOrigin = new URL(getSiteUrl()).origin;
  } catch {
    return NextResponse.json({ ok: false, error: 'The canonical site URL is not configured correctly.' }, { status: 503 });
  }

  const candidateUrls = 'source' in parsed.data
    ? sitemap().map((entry) => entry.url)
    : parsed.data.urls;
  const filtered = filterIndexNowUrls(candidateUrls, siteOrigin);
  if (filtered.urls.length === 0) {
    return NextResponse.json(
      { ok: false, error: 'No eligible public HTTPS URLs belong to the configured canonical host.', rejected: filtered.rejected },
      { status: 400 },
    );
  }

  const keyLocation = `${siteOrigin}/indexnow-key.txt`;
  let upstream: Response;
  try {
    upstream = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host: new URL(siteOrigin).host,
        key,
        keyLocation,
        urlList: filtered.urls,
      }),
      signal: AbortSignal.timeout(12_000),
      cache: 'no-store',
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Could not reach the IndexNow service. No indexing result is implied.' },
      { status: 502 },
    );
  }

  if (upstream.status !== 200 && upstream.status !== 202) {
    return NextResponse.json(
      {
        ok: false,
        error: 'The IndexNow service did not accept this submission.',
        upstreamStatus: upstream.status,
        submitted: 0,
        rejected: filtered.rejected,
      },
      { status: 502 },
    );
  }

  return NextResponse.json({
    ok: true,
    data: {
      submitted: filtered.urls.length,
      rejected: filtered.rejected,
      acceptedByIndexNow: true,
      note: 'Submission is a crawl notification, not a guarantee of indexing or ranking.',
    },
  }, { status: 200 });
}
