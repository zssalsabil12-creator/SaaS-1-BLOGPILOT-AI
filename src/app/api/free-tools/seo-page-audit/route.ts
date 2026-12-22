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

interface AuditCheck {
  label: string;
  status: 'pass' | 'warn' | 'fail' | 'info';
  detail: string;
  weight: number;
}

export interface PageAuditResult {
  url: string;
  finalUrl: string;
  statusCode: number;
  score: number;
  grade: string;
  checks: AuditCheck[];
  title: { value: string; length: number; issues: string[] };
  metaDescription: { value: string; length: number; issues: string[] };
  h1: { count: number; texts: string[]; issues: string[] };
  headings: { h2: number; h3: number; h4: number; hierarchyIssues: string[] };
  wordCount: number;
  images: { total: number; noAlt: number; issues: string[] };
  links: { internal: number; external: number; total: number; issues: string[] };
  schema: { count: number; types: string[]; issues: string[] };
  performance: { compressible: boolean; hasCdn: boolean; issues: string[] };
  canonical: { present: boolean; value: string; issues: string[] };
  lang: { present: boolean; value: string; issues: string[] };
  robots: { present: boolean; value: string; issues: string[] };
  viewport: { present: boolean };
  favicon: { present: boolean };
  httpsOnly: { present: boolean; issues: string[] };
  mobileFriendly: { present: boolean; issues: string[] };
}

function countTag(html: string, tag: string): number {
  const re = new RegExp(`<${tag}[\\s>]`, 'gi');
  return (html.match(re) || []).length;
}

function extractValues(html: string, tag: string): string[] {
  const re = new RegExp(`<${tag}[^>]*>([\s\S]*?)<\/${tag}>`, 'gi');
  const out: string[] = [];
  let m;
  while ((m = re.exec(html))) {
    const text = m[1].replace(/<[^>]+>/g, '').trim();
    if (text) out.push(text);
  }
  return out;
}

function getAttr(html: string, tag: string, attr: string): string[] {
  const re = new RegExp(`<${tag}[^>]*\\b${attr}=["']([^"']*)["'][^>]*>`, 'gi');
  const out: string[] = [];
  let m;
  while ((m = re.exec(html))) out.push(m[1]);
  return out;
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
    let res: Response;
    try {
      res = await safeFetch(parse.data.url, {
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; BlogPilotAuditBot/1.0)',
          Accept: 'text/html,application/xhtml+xml,*/*',
        },
        signal: AbortSignal.timeout(20000),
      });
    } catch {
      return NextResponse.json({ error: 'Could not fetch the page. It may be blocked or timed out.' }, { status: 422 });
    }

    const finalUrl = res.url;
    const statusCode = res.status;
    const contentType = res.headers.get('content-type') || '';
    if (statusCode >= 400 || !contentType.includes('text/html')) {
      return NextResponse.json({ error: `Page returned HTTP ${statusCode} and is not an HTML document.` }, { status: 422 });
    }
    let html = await res.text();
    html = html.slice(0, 1000000);

    const checks: AuditCheck[] = [];
    let score = 100;

    const push = (label: string, status: 'pass' | 'warn' | 'fail' | 'info', detail: string, weight = 0) => {
      checks.push({ label, status, detail, weight });
      if (status === 'fail') score -= weight;
      else if (status === 'warn') score -= Math.round(weight * 0.5);
    };

    // Title
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? titleMatch[1].replace(/<[^>]+>/g, '').trim() : '';
    const titleIssues: string[] = [];
    if (!title) titleIssues.push('Missing <title> tag.');
    else {
      if (title.length > 0 && title.length < 15) titleIssues.push('Title is very short.');
      if (title.length > 60) titleIssues.push(`Title is ${title.length} chars (recommended ≤ 60).`);
    }
    push('Title tag', title && !titleIssues.length ? 'pass' : title ? 'warn' : 'fail', title || 'Missing', 12);

    // Meta description
    const mdMatch = html.match(/<meta\s+name=["']description["']\s+content=["']([\s\S]*?)["']/i) || html.match(/<meta\s+content=["']([\s\S]*?)["']\s+name=["']description["']/i);
    const metaDescription = mdMatch ? mdMatch[1].trim() : '';
    const mdIssues: string[] = [];
    if (!metaDescription) mdIssues.push('Missing meta description.');
    else {
      if (metaDescription.length < 70) mdIssues.push('Description is short (< 70 chars).');
      if (metaDescription.length > 160) mdIssues.push(`Description is ${metaDescription.length} chars (recommended ≤ 160).`);
    }
    push('Meta description', metaDescription && mdIssues.length === 0 ? 'pass' : metaDescription ? 'warn' : 'fail', metaDescription.slice(0, 160) || 'Missing', 10);

    // Canonical
    const canMatch = html.match(/<link\s+rel=["']canonical["']\s+href=["']([^"']*)["']/i);
    const canonical = canMatch ? canMatch[1] : '';
    const canonicalIssues: string[] = [];
    if (!canonical) canonicalIssues.push('No canonical tag.');
    push('Canonical URL', canonical ? 'pass' : 'fail', canonical || 'Missing', 6);

    // H1
    const h1 = extractValues(html, 'h1');
    const h1Issues: string[] = [];
    if (h1.length === 0) h1Issues.push('Missing H1 heading.');
    else if (h1.length > 1) h1Issues.push(`${h1.length} H1s found (recommended exactly 1).`);
    if (h1[0] && h1[0].length > 70) h1Issues.push('H1 is longer than 70 chars.');
    push('H1 heading', h1.length === 1 ? 'pass' : h1.length === 0 ? 'fail' : 'warn', h1.length ? `Found ${h1.length}` : 'Missing', 12);

    // Headings hierarchy
    const h2 = countTag(html, 'h2'), h3 = countTag(html, 'h3'), h4 = countTag(html, 'h4');
    const hierarchyIssues: string[] = [];
    if (h2 === 0) hierarchyIssues.push('No H2 subheadings — structure is likely too flat.');
    if (h4 > 0 && h3 === 0) hierarchyIssues.push('H4s used without H3s (skipped hierarchy level).');
    push('Heading hierarchy', hierarchyIssues.length ? 'warn' : 'pass', `${h2}×H2 · ${h3}×H3 · ${h4}×H4`, 8);

    // Word count
    const body = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
    const wordCount = body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean).length;
    const wcIssues: string[] = [];
    if (wordCount < 300) wcIssues.push('Page is very thin (< 300 words).');
    else if (wordCount < 600) wcIssues.push('Page is a bit thin (< 600 words).');
    push('Content length', wordCount >= 600 ? 'pass' : wordCount >= 300 ? 'warn' : 'fail', `${wordCount.toLocaleString()} words on page`, 8);

    // Images + alt
    const imgSrcs = getAttr(html, 'img', 'src').filter(Boolean);
    const imgsWithAlt = getAttr(html, 'img', 'alt');
    const imgTags = (html.match(/<img[\s>]/gi) || []).length;
    const noAlt = imgTags - imgsWithAlt.length;
    const imgIssues: string[] = [];
    if (imgTags === 0) imgIssues.push('No images detected on the page.');
    else if (noAlt > 0) imgIssues.push(`${noAlt} image(s) missing alt text.`);
    push('Images & alt text', imgTags > 0 && noAlt === 0 ? 'pass' : noAlt > 0 ? 'warn' : 'info', `${imgTags} images · ${noAlt} missing alt`, 8);

    // Links
    const links = (html.match(/<a[\s>]/gi) || []).length;
    let internal = 0, external = 0;
    try {
      const base = new URL(finalUrl);
      const hrefs = getAttr(html, 'a', 'href');
      for (const h of hrefs) {
        if (!h || h.startsWith('#') || h.startsWith('javascript:')) continue;
        let u: URL;
        try { u = new URL(h, finalUrl); } catch { continue; }
        if (u.hostname === base.hostname) internal++; else external++;
      }
    } catch {}
    const linkIssues: string[] = [];
    if (links === 0) linkIssues.push('No links found.');
    else if (internal < 2) linkIssues.push('Very few internal links (build topical relevance).');
    push('Internal / external links', links > 0 && internal >= 2 ? 'pass' : 'warn', `${internal} internal · ${external} external · ${links} total`, 7);

    // Schema
    const schemaCount = (html.match(/application\/ld\+json/gi) || []).length;
    const schemaMatches = [...html.matchAll(/"@type"\s*:\s*"([^"]+)"/g)];
    const schemaTypes = [...new Set(schemaMatches.map((m) => m[1]))].slice(0, 10);
    const schemaIssues: string[] = [];
    if (schemaCount === 0) schemaIssues.push('No structured data (JSON-LD) found.');
    push('Structured data', schemaCount > 0 ? 'pass' : 'warn', `${schemaCount} JSON-LD block(s) · ${schemaTypes.join(', ') || 'none'}`, 6);

    // Lang
    const langMatch = html.match(/<html[^>]*\blang=["']([^"']*)["']/i);
    const lang = langMatch ? langMatch[1] : '';
    const langIssues: string[] = [];
    if (!lang) langIssues.push('Missing lang attribute on <html>.');
    push('Language attribute', lang ? 'pass' : 'fail', lang || 'Missing', 4);

    // viewport / mobile
    const viewportPresent = /name=["']viewport["']/i.test(html);
    const mobileIssues: string[] = [];
    if (!viewportPresent) mobileIssues.push('Missing viewport meta (not mobile-friendly).');
    push('Mobile-friendly viewport', viewportPresent ? 'pass' : 'fail', viewportPresent ? 'Viewport set' : 'Missing', 8);

    // https only
    let httpsOnlyOk = true;
    try { if (new URL(finalUrl).protocol !== 'https:') httpsOnlyOk = false; } catch { httpsOnlyOk = false; }
    const httpsIssues: string[] = [];
    if (!httpsOnlyOk) httpsIssues.push('Served over HTTP, not HTTPS.');
    push('HTTPS', httpsOnlyOk ? 'pass' : 'fail', httpsOnlyOk ? 'HTTPS enabled' : 'Not HTTPS', 5);

    // robots
    const robotsMatch = html.match(/<meta\s+name=["']robots["']\s+content=["']([^"']*)["']/i);
    const robots = robotsMatch ? robotsMatch[1] : '';
    const robotsIssues: string[] = [];
    if (robots && /noindex/i.test(robots)) robotsIssues.push('Page is set to noindex.');
    push('Robots meta', robots && !/noindex/i.test(robots) ? 'pass' : 'info', robots || 'No robots meta (default index)', 2);

    // Performance signals
    const compressible = /gzip|br|deflate/i.test(res.headers.get('content-encoding') || '') || /gzip|br|deflate/i.test(res.headers.get('content-encoding')?.toLowerCase() || '');
    const hasCdn = /cloudflare|fastly|cloudfront|akamai|cdn/i.test(JSON.stringify(Object.fromEntries(res.headers)));
    const perfIssues: string[] = [];
    if (!compressible) perfIssues.push('Response not gzip/br compressed.');
    push('Compression', compressible ? 'pass' : 'warn', compressible ? 'Gzip/Brotli enabled' : 'Not compressed', 4);
    push('CDN / caching', hasCdn || res.headers.get('cache-control') ? 'pass' : 'info', hasCdn ? 'CDN detected' : (res.headers.get('cache-control') || 'No explicit cache'), 0);

    score = Math.max(0, Math.min(100, score));
    const grade =
      score >= 90 ? 'A+' : score >= 80 ? 'A' : score >= 70 ? 'B' :
      score >= 60 ? 'C' : score >= 50 ? 'D' : 'F';

    return NextResponse.json({
      ok: true,
      result: {
        url: parse.data.url,
        finalUrl,
        statusCode,
        score,
        grade,
        checks,
        title: { value: title, length: title.length, issues: titleIssues },
        metaDescription: { value: metaDescription, length: metaDescription.length, issues: mdIssues },
        h1: { count: h1.length, texts: h1, issues: h1Issues },
        headings: { h2, h3, h4, hierarchyIssues },
        wordCount,
        images: { total: imgTags, noAlt, issues: imgIssues },
        links: { internal, external, total: links, issues: linkIssues },
        schema: { count: schemaCount, types: schemaTypes, issues: schemaIssues },
        performance: { compressible, hasCdn, issues: perfIssues },
        canonical: { present: !!canonical, value: canonical, issues: canonicalIssues },
        lang: { present: !!lang, value: lang, issues: langIssues },
        robots: { present: !!robots, value: robots, issues: robotsIssues },
        viewport: { present: viewportPresent },
        favicon: { present: /rel=["'](?:shortcut )?icon["']/i.test(html) },
        httpsOnly: { present: httpsOnlyOk, issues: httpsIssues },
        mobileFriendly: { present: viewportPresent, issues: mobileIssues },
      },
    });
  } catch (err) {
    return apiError('free-tools/seo-page-audit', err);
  }
}
