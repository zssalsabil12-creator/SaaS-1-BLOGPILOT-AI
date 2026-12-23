import { NextResponse } from 'next/server';
import { z } from 'zod';
import { validateFetchUrl } from '@/lib/url-validator';
import { apiError } from '@/lib/api-error';
import { checkRateLimit, RATE_LIMITS, getClientIp } from '@/lib/rate-limit';
import { checkUrlLength, checkBodySize } from '@/lib/input-limits';
import { measurePageSpeed, PageSpeedUnavailableError, type PageSpeedStrategy } from '@/lib/pagespeed';

const bodySchema = z.object({
  url: z.string().url().max(2048),
  strategy: z.enum(['mobile', 'desktop']).default('mobile'),
});

/**
 * Google PageSpeed Insights (real Lighthouse + CrUX) analysis.
 *
 * Returns authentic lab scores (performance/accessibility/best-practices/seo),
 * lab Core Web Vitals (LCP/INP/CLS/TBT/FCP/SI/TTFB) and real-user field data.
 *
 * When PAGESPEED_API_KEY is absent the route still attempts a genuine keyless
 * Google request (limited quota). It never fabricates a score or substitutes
 * the local direct-fetch checker's heuristic.
 */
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
    const result = await measurePageSpeed(parse.data.url, parse.data.strategy as PageSpeedStrategy);
    return NextResponse.json({ ok: true, configured: result.configured, result });
  } catch (err) {
    if (err instanceof PageSpeedUnavailableError) {
      const headers = err.retryAfterSeconds != null
        ? { 'Retry-After': String(err.retryAfterSeconds) }
        : undefined;
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status, headers });
    }
    return apiError('free-tools/pagespeed-insights', err);
  }
}
