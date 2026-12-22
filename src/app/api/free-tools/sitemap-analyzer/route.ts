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

interface SitemapEntry {
  loc: string;
  lastmod?: string;
  changefreq?: string;
  priority?: string;
}

export interface SitemapResult {
  url: string;
  entries: SitemapEntry[];
  total: number;
  byDomain: Array<{ domain: string; count: number }>;
  byPathDepth: Array<{ depth: number; count: number }>;
  withLastmod: number;
  withPriority: number;
  withChangefreq: number;
  httpUrls: number;
  pdfOrMedia: number;
  errors: string[];
  nestedSitemaps: string[];
  score: number;
  grade: string;
  recommendations: string[];
}

async function fetchText(url: string): Promise<{ text: string; status: number }> {
  const res = await safeFetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BlogPilotSitemapBot/1.0)', Accept: 'application/xml,text/xml,*/*' },
    signal: AbortSignal.timeout(15000),
  });
  return { text: await res.text(), status: res.status };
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
    const fetched = await fetchText(parse.data.url).catch(() => null);
    if (!fetched || fetched.status >= 400) {
      return NextResponse.json({ error: 'Could not fetch the sitemap URL.' }, { status: 422 });
    }
    const xml = fetched.text.slice(0, 1500000);
    const errors: string[] = [];
    const entries: SitemapEntry[] = [];
    const nestedSitemaps: string[] = [];

    if (!/<urlset|sitemapindex|<url\b/i.test(xml)) {
      return NextResponse.json({ error: 'This does not look like a sitemap XML document (no <urlset>/<sitemapindex> found).' }, { status: 422 });
    }

    // Detect sitemap index
    const indexSitemaps = [...xml.matchAll(/<sitemap>[\s\S]*?<loc>\s*([^<\s]+)\s*<\/loc>[\s\S]*?<\/sitemap>/gi)].map((m) => m[1].trim());
    if (indexSitemaps.length > 0) {
      nestedSitemaps.push(...indexSitemaps);
      // Ask for the first few child sitemaps to sample entries.
      for (const sub of indexSitemaps.slice(0, 3)) {
        try {
          if (!(await validateFetchUrl(sub)).ok) { errors.push(`Skipped nested sitemap with blocked/private URL: ${sub}`); continue; }
          const subFetched = await fetchText(sub);
          const subXml = subFetched.text.slice(0, 800000);
          const re = /<url>[\s\S]*?<\/url>/gi;
          let m;
          while ((m = re.exec(subXml))) {
            const block = m[0];
            const loc = (block.match(/<loc>\s*([^<\s]+)\s*<\/loc>/i) || [])[1]?.trim() || '';
            if (!loc) continue;
            const lastmod = (block.match(/<lastmod>\s*([^<\s]+)\s*<\/lastmod>/i) || [])[1]?.trim();
            const changefreq = (block.match(/<changefreq>\s*([^<\s]+)\s*<\/changefreq>/i) || [])[1]?.trim();
            const priority = (block.match(/<priority>\s*([^<\s]+)\s*<\/priority>/i) || [])[1]?.trim();
            entries.push({ loc, lastmod, changefreq, priority });
          }
        } catch { errors.push(`Could not fetch nested sitemap: ${sub}`); }
      }
    } else {
      const re = /<url>[\s\S]*?<\/url>/gi;
      let m;
      while ((m = re.exec(xml))) {
        const block = m[0];
        const loc = (block.match(/<loc>\s*([^<\s]+)\s*<\/loc>/i) || [])[1]?.trim() || '';
        if (!loc) continue;
        const lastmod = (block.match(/<lastmod>\s*([^<\s]+)\s*<\/lastmod>/i) || [])[1]?.trim();
        const changefreq = (block.match(/<changefreq>\s*([^<\s]+)\s*<\/changefreq>/i) || [])[1]?.trim();
        const priority = (block.match(/<priority>\s*([^<\s]+)\s*<\/priority>/i) || [])[1]?.trim();
        entries.push({ loc, lastmod, changefreq, priority });
      }
    }

    if (entries.length === 0 && nestedSitemaps.length === 0 && indexSitemaps.length === 0) {
      return NextResponse.json({ error: 'No <url> entries found in this sitemap.' }, { status: 422 });
    }

    const total = entries.length;
    const domainCount = new Map<string, number>();
    const depthCount = new Map<number, number>();
    let withLastmod = 0, withPriority = 0, withChangefreq = 0, httpUrls = 0, pdfOrMedia = 0;
    for (const e of entries) {
      try {
        const u = new URL(e.loc);
        domainCount.set(u.hostname, (domainCount.get(u.hostname) || 0) + 1);
        const p = u.pathname.split('/').filter(Boolean).length;
        depthCount.set(p, (depthCount.get(p) || 0) + 1);
        if (u.protocol !== 'https:') httpUrls++;
        if (/\.(pdf|jpe?g|png|webp|gif|zip|mp4|avi)$/i.test(u.pathname)) pdfOrMedia++;
      } catch { errors.push(`Invalid URL in sitemap: ${e.loc.slice(0, 80)}`); }
      if (e.lastmod) withLastmod++;
      if (e.priority) withPriority++;
      if (e.changefreq) withChangefreq++;
    }
    const byDomain = [...domainCount.entries()].map(([domain, count]) => ({ domain, count })).sort((a, b) => b.count - a.count).slice(0, 10);
    const byPathDepth = [...depthCount.entries()].map(([depth, count]) => ({ depth, count })).sort((a, b) => a.depth - b.depth);

    let score = 100;
    const recs: string[] = [];
    if (entries.length === 0) { score -= 40; recs.push('No URLs found in the sampled child sitemaps.'); }
    else if (entries.length < 10) { score -= 15; recs.push('Sitemap is very small — make sure it only lists indexable pages.'); }
    else if (entries.length > 49000) { score -= 10; recs.push(`Sitemap has ${entries.length} entries — split into multiple sitemaps under 50k URLs each.`); }
    const lastmodPct = total ? Math.round((withLastmod / total) * 100) : 0;
    if (lastmodPct < 50) { score -= 12; recs.push(`Only ${lastmodPct}% of URLs include <lastmod> — add it to help crawlers detect changes.`); }
    else if (lastmodPct > 0) { score -= 0; }
    if (httpUrls > 0) { score -= 10; recs.push(`${httpUrls} URL(s) served over HTTP — use HTTPS URLs in the sitemap.`); }
    if (pdfOrMedia > 0) { score -= 6; recs.push(`${pdfOrMedia} URLs point to files (PDFs/media) — these usually don't belong in a standard sitemap.`); }
    if (byDomain.length > 1) { score -= 8; recs.push('Sitemap contains multiple hostnames — consider splitting per subdomain.'); }
    if (nestedSitemaps.length > 0 && entries.length === 0) { score -= 10; recs.push('This is a sitemap index — ensure each child sitemap returns valid <urlset>.'); }
    if (recs.length === 0) recs.push('Sitemap looks healthy. Keep lastmod dates accurate for best crawl efficiency.');

    score = Math.max(0, Math.min(100, score));
    const grade = score >= 90 ? 'A+' : score >= 80 ? 'A' : score >= 70 ? 'B' : score >= 60 ? 'C' : 'D';

    return NextResponse.json({
      ok: true,
      result: {
        url: fetched.status ? parse.data.url : parse.data.url,
        entries: entries.slice(0, 5000),
        total,
        byDomain,
        byPathDepth,
        withLastmod,
        withPriority,
        withChangefreq,
        httpUrls,
        pdfOrMedia,
        errors,
        nestedSitemaps,
        score,
        grade,
        recommendations: recs,
      },
    });
  } catch (err) {
    return apiError('free-tools/sitemap-analyzer', err);
  }
}