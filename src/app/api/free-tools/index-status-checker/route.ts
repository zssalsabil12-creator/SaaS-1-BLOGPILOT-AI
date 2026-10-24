import { NextResponse } from 'next/server';
import { z } from 'zod';
import { validateFetchUrl } from '@/lib/url-validator';
import { apiError } from '@/lib/utils';
import { checkRateLimit, RATE_LIMITS, getClientIp } from '@/lib/rate-limit';
import { checkUrlLength, checkBodySize } from '@/lib/input-limits';
import { searchSerper } from '@/lib/serp';
import { normalizeUrl, stripProtocol, linkMatches } from '@/lib/serp-url';

const bodySchema = z.object({
  url: z.string().url().max(2048),
});

export interface IndexStatusResult {
  url: string;
  domain: string;
  pagesIndexed: number | null;
  countSource: string;
  pageMatched: boolean;
  matchedUrl: string | null;
  topResults: Array<{ position: number; title: string; link: string; snippet?: string }>;
  indexed: boolean;
  score: number;
  grade: string;
  recommendations: string[];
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
    const url = parse.data.url;
    const host = new URL(url).hostname;
    const bareDomain = host.replace(/^www\./i, '');
    const targetNorm = normalizeUrl(url);

    // 1) How many pages of this domain are indexed? Try bare domain, then the
    //    www variant as a fallback (Google treats them as separate footprints).
    let siteResults: Awaited<ReturnType<typeof searchSerper>> | null = null;
    const candidates = [bareDomain, bareDomain.startsWith('www') ? bareDomain.replace(/^www\./, '') : `www.${bareDomain}`];
    for (const d of [...new Set(candidates)]) {
      try {
        const res = await searchSerper(`site:${d}`, 10);
        if (res.results.length > 0) { siteResults = res; break; }
      } catch { /* try next candidate */ }
    }

    const totalFromRaw = Number(siteResults?.raw?.searchInformation?.totalResults);
    const rawCount = Number.isFinite(totalFromRaw) && totalFromRaw > 0 ? totalFromRaw : null;
    // Serper sometimes omits totalResults; if any organic result came back the
    // domain is clearly indexed, so treat the sample size as a floor.
    const pagesIndexed = rawCount ?? (siteResults && siteResults.results.length > 0 ? siteResults.results.length : null);
    const countSource = rawCount !== null ? 'serper' : siteResults ? 'serper (sample)' : 'unknown';

    const topResults: IndexStatusResult['topResults'] = (siteResults?.results ?? []).slice(0, 5).map((r) => ({
      position: r.position,
      title: (r.title || '').slice(0, 160),
      link: r.link || '',
      snippet: (r.snippet || '').slice(0, 220),
    }));

    // 2) Is this exact URL in the index? Query the quoted URL (a few variants)
    //    and match normalized (protocol/www/slash/query-insensitive).
    let pageMatched = false;
    let matchedUrl: string | null = null;
    const pageVariants = [stripProtocol(url), url.replace(/\/+$/, ''), stripProtocol(url).replace(/\/+$/, '')];
    for (const v of [...new Set(pageVariants)]) {
      try {
        const exact = await searchSerper(`"${v}"`, 10);
        const hit = exact.results.find((r) => linkMatches(r.link || '', targetNorm));
        if (hit && hit.link) {
          pageMatched = true;
          matchedUrl = hit.link;
          break;
        }
      } catch { /* try next variant */ }
    }

    // A site: hit is the primary signal that the domain is indexed; page-level
    // confirmation is a bonus. Absence of a page match with a live domain is
    // "possibly not indexed yet", never a hard negative.
    const domainIndexed = siteResults !== null && siteResults.results.length > 0;
    const indexed = domainIndexed;

    let grade: string;
    let score: number;
    if (pageMatched) {
      score = pagesIndexed !== null ? (pagesIndexed > 1000 ? 97 : pagesIndexed > 100 ? 92 : 85) : 88;
      grade = pagesIndexed !== null && pagesIndexed > 0 ? 'A' : 'B';
    } else if (domainIndexed) {
      score = 70;
      grade = 'C';
    } else if (pagesIndexed !== null) {
      score = 25;
      grade = 'F';
    } else {
      score = 40;
      grade = 'D';
    }

    const recommendations: string[] = [];
    if (pageMatched) {
      recommendations.push(`Great news — this exact URL is in Google's index${pagesIndexed !== null ? `, part of a ${pagesIndexed.toLocaleString()}-page indexed footprint.` : '.'}`);
      recommendations.push('Check the page for thin content, crawlability, and internal links before pushing for higher rankings.');
    } else if (domainIndexed) {
      recommendations.push('Your site is indexed, but the exact URL did not confirm a page-level match. Common causes: noindex tag, canonical pointing elsewhere, or the page was discovered but not yet crawled.');
      recommendations.push('Wait a few days after publishing, then check again — fresh URLs often take days to appear in this check.');
      recommendations.push('Submit the URL via IndexNow (free tool) and make sure it is reachable from your homepage.');
    } else if (pagesIndexed !== null) {
      recommendations.push('Zero indexed pages detected for this domain — verify you are not blocked by robots.txt, noindex, or a recently migrated domain without redirects.');
      recommendations.push('Check Google Search Console for manual actions and confirm the site has been submitted.');
    } else {
      recommendations.push('The live SERP API did not return a count — verify the URL is public and retry. The page-level match check still ran.');
    }

    const results: IndexStatusResult = {
      url,
      domain: bareDomain,
      pagesIndexed,
      countSource,
      pageMatched,
      matchedUrl,
      topResults,
      indexed,
      score,
      grade,
      recommendations,
    };
    return NextResponse.json({ ok: true, result: results });
  } catch (err) {
    return apiError('free-tools/index-status-checker', err);
  }
}