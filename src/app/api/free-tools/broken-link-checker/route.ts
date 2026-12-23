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

interface LinkCheck {
  href: string;
  text: string;
  internal: boolean;
  status: number;
  ok: boolean;
}

export interface BrokenLinkResult {
  url: string;
  total: number;
  checked: number;
  broken: number;
  internal: number;
  external: number;
  links: LinkCheck[];
  skipped: string[];
  score: number;
  grade: string;
  recommendations: string[];
}

const MAX_LINKS = 40;
const CONCURRENCY = 5;
const SKIP_PREFIXES = ['mailto:', 'tel:', 'sms:', 'javascript:', 'data:', 'ftp:', '#'];

const MAX_REDIRECTS = 5;

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_match, code: string) => {
      const point = Number(code);
      return Number.isFinite(point) && point >= 0 && point <= 0x10ffff
        ? String.fromCodePoint(point) : _match;
    })
    .replace(/&#x([\da-f]+);/gi, (_match, code: string) => {
      const point = Number.parseInt(code, 16);
      return Number.isFinite(point) && point >= 0 && point <= 0x10ffff
        ? String.fromCodePoint(point) : _match;
    });
}

async function checkLink(href: string): Promise<number> {
  // The page's <a> targets and any redirect destinations are untrusted input.
  // Re-validate each hop through the SSRF guard before fetching it.
  const hopStart = await validateFetchUrl(href);
  if (!hopStart.ok) return 0;

  let current = href;
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const hopCheck = await validateFetchUrl(current);
      if (!hopCheck.ok) return 0;

      const res = await fetch(current, {
        method: 'GET',
        redirect: 'manual',
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BlogPilotLinkBot/1.0)', Range: 'bytes=0-0' },
        signal: AbortSignal.timeout(12000),
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) return res.status;
        const next = new URL(loc, current).href;
        // Guard against a redirect loop and private-range bounce.
        if (next === current) return res.status;
        current = next;
        continue;
      }
      return res.status;
    }
    return 0; // redirect cap exceeded
  } catch {
    return 0; // network / timeout / DNS error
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
    const res = await safeFetch(parse.data.url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BlogPilotLinkBot/1.0)', Accept: 'text/html,*/*' },
      signal: AbortSignal.timeout(20000),
    }).catch(() => null);
    if (!res || res.status >= 400) {
      return NextResponse.json({ error: 'Could not fetch the page to analyze its links.' }, { status: 422 });
    }
    const html = (await res.text()).slice(0, 1000000);
    const base = new URL(res.url || parse.data.url);

    const anchorRe = /<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi;
    const seen = new Set<string>();
    const links: Array<{ href: string; text: string }> = [];
    const skipped: string[] = [];
    let m;
    while ((m = anchorRe.exec(html)) && links.length < MAX_LINKS) {
      const hrefMatch = m[1].match(/(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+))/i);
      if (!hrefMatch) continue;
      let href = decodeHtmlEntities(hrefMatch[1] ?? hrefMatch[2] ?? hrefMatch[3] ?? '').trim();
      const text = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, ' '))
        .replace(/\s+/g, ' ').trim().slice(0, 80) || '(link)';
      const matchedPrefix = SKIP_PREFIXES.find((p) => href.toLowerCase().startsWith(p));
      if (matchedPrefix) { skipped.push(`${href} (${matchedPrefix.replace(':', '')} link)`); continue; }
      try {
        href = new URL(href, base).href;
      } catch { continue; }
      if (seen.has(href)) continue;
      seen.add(href);
      links.push({ href, text });
    }

    if (links.length === 0) {
      return NextResponse.json({ error: 'No standard HTML links (<a href="...">) were found on this page. Try a public article or content page that contains clickable links.' }, { status: 422 });
    }

    // Check with bounded concurrency.
    const results: LinkCheck[] = new Array(links.length);
    const baseHost = base.hostname;
    let cursor = 0;
    async function worker() {
      while (cursor < links.length) {
        const i = cursor++;
        const l = links[i];
        const linkHost = new URL(l.href).hostname.replace(/^www\./i, '');
        const internal = linkHost === baseHost.replace(/^www\./i, '');
        const status = await checkLink(l.href);
        results[i] = { ...l, internal, status, ok: status >= 200 && status < 400 };
      }
    }
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, links.length) }, worker));

    const broken = results.filter((l) => !l.ok);
    const internal = results.filter((l) => l.internal);
    const external = results.filter((l) => !l.internal);

    let score = 100;
    const pct = results.length ? (broken.length / results.length) * 100 : 0;
    if (pct === 0) { /* keep 100 */ }
    else if (pct < 5) score -= 10;
    else if (pct < 15) score -= 30;
    else score -= Math.min(60, Math.round(pct * 1.5));
    if (broken.length === 0 && skipped.length === 0) score = Math.min(100, score + 3);
    score = Math.max(0, Math.min(100, Math.round(score)));
    const grade = score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : score >= 40 ? 'D' : 'F';

    const recommendations: string[] = [];
    if (broken.length === 0) recommendations.push('No broken links detected — keep an eye on external sites you link out to.');
    else {
      recommendations.push(`${broken.length} of ${results.length} links are broken (${pct.toFixed(0)}%). Fix external 404s first — they cost trust and equity.`);
      const ext = broken.filter((l) => !l.internal);
      const int = broken.filter((l) => l.internal);
      if (int.length > 0) recommendations.push(`${int.length} internal link${int.length > 1 ? 's' : ''} broken — these pass 404 signals around your own site.`);
      if (ext.length > 0) recommendations.push(`${ext.length} external link${ext.length > 1 ? 's' : ''} broken — either remove them or update to the new destination.`);
    }
    if (skipped.length > 20) recommendations.push(`${skipped.length} links skipped (mailto/tel/javascript). Only http(s) links were checked for validity.`);

    return NextResponse.json({
      ok: true,
      result: {
        url: res.url || parse.data.url,
        total: results.length,
        checked: results.length,
        broken: broken.length,
        internal: internal.length,
        external: external.length,
        links: results,
        skipped,
        score,
        grade,
        recommendations,
      },
    });
  } catch (err) {
    return apiError('free-tools/broken-link-checker', err);
  }
}