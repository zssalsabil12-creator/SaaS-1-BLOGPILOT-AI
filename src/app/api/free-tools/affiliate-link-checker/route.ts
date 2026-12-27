import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError } from '@/lib/api-error';
import { checkBodySize, checkUrlLength } from '@/lib/input-limits';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { safeFetch } from '@/lib/safe-fetch';
import { validateFetchUrl } from '@/lib/url-validator';
import { inspectAffiliateLinkUrl } from '@/lib/free-tools/affiliate-link-inspector';

const MAX_LINKS = 5;
const CONCURRENCY = 3;
const MAX_REDIRECTS = 5;

const bodySchema = z.object({
  urls: z.array(z.string().trim().min(1).max(2048)).min(1).max(MAX_LINKS),
});

interface AffiliateLinkCheckResult {
  inputUrl: string;
  hostname: string | null;
  status: number | null;
  statusText: string;
  ok: boolean;
  finalUrl: string | null;
  finalHostname: string | null;
  redirected: boolean;
  trackingParameterNames: string[];
  destinationTrackingParameterNames: string[];
  trackingSignalFound: boolean;
  error?: string;
}

async function checkAffiliateLink(inputUrl: string): Promise<AffiliateLinkCheckResult> {
  const inspection = inspectAffiliateLinkUrl(inputUrl);
  if (!inspection.valid || !inspection.normalizedUrl || !inspection.hostname) {
    return {
      inputUrl,
      hostname: null,
      status: null,
      statusText: 'Invalid URL',
      ok: false,
      finalUrl: null,
      finalHostname: null,
      redirected: false,
      trackingParameterNames: [],
      destinationTrackingParameterNames: [],
      trackingSignalFound: false,
      error: inspection.error || 'Invalid URL.',
    };
  }

  const lengthCheck = checkUrlLength(inspection.normalizedUrl);
  if (!lengthCheck.ok) {
    return {
      inputUrl,
      hostname: inspection.hostname,
      status: null,
      statusText: 'URL too long',
      ok: false,
      finalUrl: null,
      finalHostname: null,
      redirected: false,
      trackingParameterNames: inspection.trackingParameterNames,
      destinationTrackingParameterNames: [],
      trackingSignalFound: inspection.trackingParameterNames.length > 0,
      error: lengthCheck.error,
    };
  }

  const safetyCheck = await validateFetchUrl(inspection.normalizedUrl);
  if (!safetyCheck.ok) {
    return {
      inputUrl,
      hostname: inspection.hostname,
      status: null,
      statusText: 'Blocked',
      ok: false,
      finalUrl: null,
      finalHostname: null,
      redirected: false,
      trackingParameterNames: inspection.trackingParameterNames,
      destinationTrackingParameterNames: [],
      trackingSignalFound: inspection.trackingParameterNames.length > 0,
      error: safetyCheck.error || 'This destination is not allowed.',
    };
  }

  try {
    const response = await safeFetch(inspection.normalizedUrl, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; BlogPilotAffiliateLinkChecker/1.0)',
        Accept: 'text/html,application/xhtml+xml,*/*',
        Range: 'bytes=0-0',
      },
      signal: AbortSignal.timeout(10000),
      maxRedirects: MAX_REDIRECTS,
    });

    const finalUrl = response.url || inspection.normalizedUrl;
    const finalInspection = inspectAffiliateLinkUrl(finalUrl);
    const finalHostname = finalInspection.valid ? finalInspection.hostname ?? null : null;
    const status = response.status;
    const destinationTrackingParameterNames = finalInspection.trackingParameterNames;
    await response.body?.cancel().catch(() => undefined);

    return {
      inputUrl: inspection.normalizedUrl,
      hostname: inspection.hostname,
      status,
      statusText: response.statusText || '',
      ok: status >= 200 && status < 400,
      finalUrl,
      finalHostname,
      redirected: finalUrl !== inspection.normalizedUrl,
      trackingParameterNames: inspection.trackingParameterNames,
      destinationTrackingParameterNames,
      trackingSignalFound:
        inspection.trackingParameterNames.length > 0 || destinationTrackingParameterNames.length > 0,
      ...(status >= 400 ? { error: 'The destination responded with an HTTP error status.' } : {}),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    const blocked = message.includes('Blocked unsafe fetch URL');
    const redirectLimit = message.includes('Too many redirects');

    return {
      inputUrl: inspection.normalizedUrl,
      hostname: inspection.hostname,
      status: null,
      statusText: blocked ? 'Blocked redirect' : redirectLimit ? 'Redirect limit exceeded' : 'No response',
      ok: false,
      finalUrl: null,
      finalHostname: null,
      redirected: false,
      trackingParameterNames: inspection.trackingParameterNames,
      destinationTrackingParameterNames: [],
      trackingSignalFound: inspection.trackingParameterNames.length > 0,
      error: blocked
        ? 'A redirect destination was blocked by the URL safety check.'
        : redirectLimit
          ? 'The link redirected too many times.'
          : 'The link could not be reached. It may have timed out or the host may be unavailable.',
    };
  }
}

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const limit = await checkRateLimit(`affiliate-link-checker:${ip}`, {
    windowMs: 60_000,
    maxRequests: 4,
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Too many link checks. Please wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil((limit.resetAt - Date.now()) / 1000)) } },
    );
  }

  const sizeCheck = await checkBodySize(req);
  if (!sizeCheck.ok) {
    return NextResponse.json({ ok: false, error: sizeCheck.error }, { status: 413 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'Submit between one and five HTTP or HTTPS URLs, with a maximum length of 2,048 characters each.' },
      { status: 400 },
    );
  }

  try {
    const uniqueUrls = Array.from(new Set(parsed.data.urls.map((url) => url.trim())));
    const results: AffiliateLinkCheckResult[] = new Array(uniqueUrls.length);
    let cursor = 0;

    async function worker() {
      while (cursor < uniqueUrls.length) {
        const index = cursor++;
        results[index] = await checkAffiliateLink(uniqueUrls[index]);
      }
    }

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, uniqueUrls.length) }, () => worker()),
    );

    return NextResponse.json({
      ok: true,
      result: {
        total: results.length,
        checked: results.filter((item) => item.status !== null).length,
        healthy: results.filter((item) => item.ok).length,
        issues: results.filter((item) => !item.ok).length,
        trackingSignals: results.filter((item) => item.trackingSignalFound).length,
        results,
      },
    });
  } catch (error) {
    return apiError('free-tools/affiliate-link-checker', error);
  }
}
