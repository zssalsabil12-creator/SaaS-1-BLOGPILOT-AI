import { NextResponse } from 'next/server';
import { z } from 'zod';
import { validateFetchUrl } from '@/lib/url-validator';
import { safeFetch } from '@/lib/safe-fetch';
import { apiError } from '@/lib/api-error';
import { checkRateLimit, RATE_LIMITS, getClientIp } from '@/lib/rate-limit';
import { checkUrlLength, checkBodySize } from '@/lib/input-limits';

const bodySchema = z.object({
  url: z.string().url().max(2048),
});

export interface SpeedResult {
  url: string;
  finalUrl: string;
  ttfbMs: number;
  totalMs: number;
  bytes: number;
  prettifiedBytes: string;
  statusCode: number;
  compression: { detected: boolean; algorithm: string };
  cacheControl: string | null;
  cdnDetected: boolean;
  requests?: { html: number; assets: number } | null;
  redirects: { count: number; chain: Array<{ from: string; to: string; status: number }> };
  score: number;
  grade: string;
  recommendations: string[];
}

function prettifyBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const UA = 'Mozilla/5.0 (compatible; BlogPilotSpeedBot/1.0)';

interface TimedFetch {
  res: Response;
  ttfbMs: number;
  totalMs: number;
  body: string;
}

/**
 * Fetches a URL and measures a REAL time-to-first-byte: the wall-clock time
 * until the first chunk of the response body arrives. Returns the body text
 * from the same stream so callers do not need a second read.
 */
async function timedFetch(url: string, headers: HeadersInit): Promise<TimedFetch> {
  const start = Date.now();
  const res = await safeFetch(url, {
    method: 'GET',
    headers,
    signal: AbortSignal.timeout(20000),
  });

  if (!res.body) {
    return { res, ttfbMs: Date.now() - start, totalMs: Date.now() - start, body: '' };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  try {
    const { value } = await reader.read();
    const ttfbMs = Date.now() - start;
    let body = value ? decoder.decode(value, { stream: true }) : '';
    while (true) {
      const { done, value: chunk } = await reader.read();
      if (done) break;
      body += decoder.decode(chunk, { stream: true });
      if (body.length > 600000) {
        await reader.cancel().catch(() => {});
        break;
      }
    }
    return { res, ttfbMs, totalMs: Date.now() - start, body };
  } catch {
    return { res, ttfbMs: Date.now() - start, totalMs: Date.now() - start, body: '' };
  }
}

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = await checkRateLimit(`free-tool:${ip}`, RATE_LIMITS.publicAnalyzer);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Too many requests. Please wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } },
    );
  }
  const sizeCheck = await checkBodySize(req);
  if (!sizeCheck.ok) return NextResponse.json({ ok: false, error: sizeCheck.error }, { status: 413 });

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const parse = bodySchema.safeParse(body);
  if (!parse.success) {
    return NextResponse.json({ error: 'Invalid input', details: parse.error.flatten() }, { status: 400 });
  }
  const urlCheck = await validateFetchUrl(parse.data.url);
  if (!urlCheck.ok) return NextResponse.json({ error: urlCheck.error }, { status: 400 });
  const urlSize = checkUrlLength(parse.data.url);
  if (!urlSize.ok) return NextResponse.json({ ok: false, error: urlSize.error }, { status: 413 });

  try {
    // Trace the redirect chain with manual follow (each hop SSRF-guarded).
    const chain: Array<{ from: string; to: string; status: number }> = [];
    let finalUrl = parse.data.url;

    const initialCheck = await validateFetchUrl(finalUrl);
    if (!initialCheck.ok) {
      return NextResponse.json({ error: initialCheck.error }, { status: 400 });
    }
    // Measure REAL time-to-first-byte with a streaming fetch, following hops.
    const timed = await timedFetch(finalUrl, {
      'User-Agent': UA,
      Accept: 'text/html,*/*',
    }).catch(() => null);
    if (!timed) {
      return NextResponse.json({ error: 'Could not reach the URL (timeout or DNS failure).' }, { status: 422 });
    }

    const finalRes = timed.res;
    const statusCode = finalRes.status;
    const ttfbMs = timed.ttfbMs;
    const totalMs = timed.totalMs;
    const html = timed.body;

    // safeFetch validates every redirect destination before following it.
    if (statusCode >= 300 && statusCode < 400) {
      const location = finalRes.headers.get('location');
      if (location) chain.push({ from: finalUrl, to: new URL(location, finalUrl).href, status: statusCode });
    }

    const enc = finalRes.headers.get('content-encoding') || '';
    const compression = enc ? { detected: true, algorithm: enc.toUpperCase() } : { detected: false, algorithm: 'none' };
    const cacheControl = finalRes.headers.get('cache-control');
    const headersObj = Object.fromEntries(finalRes.headers.entries());
    const cdnDetected = /cloudflare|fastly|cloudfront|akamai|cache/gi.test(JSON.stringify(headersObj));
    const bytes = parseInt(finalRes.headers.get('content-length') || '0', 10) || 0;

    // Count asset references from the HTML (cheap approx).
    const cssCount = (html.match(/<link[^>]*rel=["']stylesheet["']/gi) || []).length;
    const jsCount = (html.match(/<script[^>]*src=["']/gi) || []).length;
    const imgCount = (html.match(/<img[\s>]/gi) || []).length;
    const requests = { html: 1, assets: cssCount + jsCount + imgCount };

    let score = 100;
    const recs: string[] = [];
    if (totalMs < 500) recs.push('Fast response time — keep it under ~1s for best UX.');
    else if (totalMs < 1000) { score -= 10; recs.push('Response time under 1s — room to tighten TTFB further with edge caching.'); }
    else if (totalMs < 2500) { score -= 20; recs.push('Response time between 1–2.5s — consider a CDN, server caching, or faster host.'); }
    else { score -= 40; recs.push('Response time over 2.5s is slow — invest in a CDN, caching, and performance tuning.'); }
    if (bytes === 0) { /* unknown */ }
    else if (bytes > 1024 * 1024) { score -= 15; recs.push(`HTML document is ${prettifyBytes(bytes)} — large documents delay first contentful paint.`); }
    else if (bytes > 300 * 1024 && cssCount + jsCount > 0) { score -= 6; }
    if (!compression.detected) { score -= 12; recs.push('No gzip/brotli compression detected — enable it on your server to cut transfer size dramatically.'); }
    if (!cacheControl) { score -= 8; recs.push('No Cache-Control header — add one so repeat visits load instantly.'); }
    else if (/max-age=0|no-cache/i.test(cacheControl)) { recs.push('Cache-Control forbids caching — revisit caching rules for static assets.'); }
    if (!cdnDetected) { score -= 6; recs.push('No CDN/cache hints detected — global caching can sharply reduce TTFB.'); }
    if (statusCode >= 400) { score -= 25; recs.push(`Page returned HTTP ${statusCode} — fix this before worrying about speed.`); }
    if (imgCount >= 25) { score -= 6; recs.push(`${imgCount} images on the page — consider lazy loading and modern formats (WebP/AVIF).`); }
    if (recs.length === 0) recs.push('Great performance profile — keep monitoring as you add features.');

    score = Math.max(0, Math.min(100, score));
    const grade = score >= 90 ? 'A+' : score >= 80 ? 'A' : score >= 70 ? 'B' : score >= 60 ? 'C' : score >= 50 ? 'D' : 'F';

    return NextResponse.json({
      ok: true,
      result: {
        url: parse.data.url,
        finalUrl: finalRes.url || finalUrl,
        ttfbMs,
        totalMs,
        bytes,
        prettifiedBytes: bytes ? prettifyBytes(bytes) : 'unknown',
        statusCode,
        compression,
        cacheControl,
        cdnDetected,
        requests,
        redirects: { count: chain.length, chain },
        score,
        grade,
        recommendations: recs,
      },
    });
  } catch (err) {
    return apiError('free-tools/page-speed-checker', err);
  }
}