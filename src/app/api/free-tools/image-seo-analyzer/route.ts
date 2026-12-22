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

interface ImageRow {
  src: string;
  alt: string;
  hasAlt: boolean;
  filename: string;
  descriptiveFilename: boolean;
  width: number;
  height: number;
  hasDimensions: boolean;
  hasLazyLoading: boolean;
  isLargestContentful: boolean;
  checkmarks: string[];
}

export interface ImageSeoResult {
  url: string;
  totalImages: number;
  missingAlt: number;
  totalWithAlt: number;
  altCoverage: number;
  descriptiveFilenames: number;
  missingDimensions: number;
  noLazyLoading: number;
  duplicates: number;
  score: number;
  grade: string;
  largestImages: Array<{ src: string; width: number; height: number }>;
  images: ImageRow[];
  recommendations: string[];
  cdnDetected: boolean;
}

function resolveSrc(src: string, base: string): string {
  if (!src) return '';
  try { return new URL(src, base).href; } catch { return src; }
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
      method: 'GET',
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BlogPilotImageBot/1.0)', Accept: 'text/html,*/*' },
      signal: AbortSignal.timeout(20000),
    }).catch(() => null);
    if (!res || res.status >= 400) {
      return NextResponse.json({ error: 'Could not fetch the page to read its images.' }, { status: 422 });
    }
    const finalUrl = res.url;
    let html = await res.text();
    html = html.slice(0, 800000);

    // Parse <img> tags fully.
    const imgRe = /<img\b[^>]*>/gi;
    const images: ImageRow[] = [];
    let m;
    while ((m = imgRe.exec(html))) {
      const tag = m[0];
      const src = encodeURI(resolveSrc((tag.match(/\bsrc=["']([^"']*)["']/i) || [])[1] || '', finalUrl));
      const altAttr = (tag.match(/\balt=["']([^"']*)["']/i) || [])[1] || '';
      const widthAttr = (tag.match(/\bwidth=["']?(\d+)["']?/i) || [])[1];
      const heightAttr = (tag.match(/\bheight=["']?(\d+)["']?/i) || [])[1];
      const width = widthAttr ? parseInt(widthAttr, 10) : 0;
      const height = heightAttr ? parseInt(heightAttr, 10) : 0;
      const hasLazyLoading = /loading\s*=\s*["']lazy["']/i.test(tag);
      const srcset = (tag.match(/\bsrcset=["'][^"']*["']/i) || [])[1] || '';
      // Treat srcset images (particularly 1x of responsive shots) as LCP candidates loosely.
      const filename = (() => {
        try {
          const pathname = new URL(resolveSrc((tag.match(/\bsrc=["']([^"']*)["']/i) || [])[1] || '', finalUrl)).pathname;
          return pathname.split('/').pop() || '';
        } catch { return ''; }
      })();
      const descriptiveFilename = /[a-z]{3,}/
        .test((filename || '').replace(/^[\d-]+/, '').split('.')[0] || '');

      const checkmarks: string[] = [];
      if (altAttr) checkmarks.push('alt');
      if (width && height) checkmarks.push('dimensions');
      if (!tag.toLowerCase().includes('loading')) checkmarks.push('lazy');

      images.push({
        src: src || resolveSrc((tag.match(/\bsrc=["']([^"']*)["']/i) || [])[1] || '', finalUrl),
        alt: altAttr,
        hasAlt: !!altAttr,
        filename,
        descriptiveFilename,
        width,
        height,
        hasDimensions: width > 0 && height > 0,
        hasLazyLoading,
        isLargestContentful: srcset === '' && width >= 500,
        checkmarks,
      });
    }

    // Dedupe by src.
    const seen = new Map<string, ImageRow>();
    for (const img of images) {
      const key = img.src || img.filename;
      seen.set(key, img);
    }
    const uniqueImages = [...seen.values()];
    const duplicates = images.length - uniqueImages.length;
    // Dedupe by alt too (reused decorative alt text).
    const altKeys = new Set<string>();
    let repeatedAlt = 0;
    for (const img of uniqueImages) {
      const a = img.alt.toLowerCase();
      if (a) { if (altKeys.has(a)) repeatedAlt++; else altKeys.add(a); }
    }

    const missingAlt = uniqueImages.filter((i) => !i.hasAlt).length;
    const totalWithAlt = uniqueImages.length - missingAlt;
    const altCoverage = uniqueImages.length ? Math.round((totalWithAlt / uniqueImages.length) * 100) : 0;
    const descriptiveFilenames = uniqueImages.filter((i) => i.descriptiveFilename).length;
    const missingDimensions = uniqueImages.filter((i) => !i.hasDimensions).length;
    const noLazyLoading = uniqueImages.filter((i) => !i.hasLazyLoading).length;
    const cdnDetected = /cloudflare|fastly|cloudfront|akamai|imgix|images?\.|cdn/i.test(JSON.stringify(Object.fromEntries(res.headers))) || uniqueImages.some((i) => /cdn|imgix|cloudfront|cloudinary/.test(i.src));

    let score = 100;
    const recs: string[] = [];
    if (uniqueImages.length === 0) {
      score -= 20; recs.push('No images detected — pages with relevant images tend to perform better.');
    }
    if (missingAlt > 0) { score -= Math.min(25, missingAlt * 4); recs.push(`Add descriptive alt text to ${missingAlt} image(s) for accessibility and image SEO.`); }
    if (repeatedAlt > 0) { score -= Math.min(10, repeatedAlt * 2); recs.push('Several images share identical alt text — make each alt precise and unique.'); }
    if (missingDimensions > 0) { score -= Math.min(15, missingDimensions * 2); recs.push(`Set explicit width/height on ${missingDimensions} image(s) to prevent layout shift (CLS).`); }
    if (noLazyLoading > 0) { score -= Math.min(15, noLazyLoading * 3); recs.push(`Add loading="lazy" to ${noLazyLoading} non-LCP image(s) to speed up initial load.`); }
    if (!cdnDetected) { score -= 6; recs.push('Consider serving images from a CDN (or next/image) for faster delivery.'); }
    const descriptivePct = uniqueImages.length ? Math.round((descriptiveFilenames / uniqueImages.length) * 100) : 100;
    if (descriptivePct < 70) { score -= 8; recs.push('Use descriptive, hyphenated filenames (e.g. blue-running-shoes.jpg) instead of generic names.'); }
    if (recs.length === 0) recs.push('Your image setup looks solid. Keep adding descriptive alt text to new media.');

    score = Math.max(0, Math.min(100, score));
    const grade =
      score >= 90 ? 'A+' : score >= 80 ? 'A' : score >= 70 ? 'B' :
      score >= 60 ? 'C' : score >= 50 ? 'D' : 'F';

    const largestImages = [...uniqueImages]
      .filter((i) => i.width > 0 && i.hasDimensions)
      .sort((a, b) => (b.width * b.height) - (a.width * a.height))
      .slice(0, 5)
      .map((i) => ({ src: i.src, width: i.width, height: i.height }));

    return NextResponse.json({
      ok: true,
      result: {
        url: finalUrl,
        totalImages: uniqueImages.length,
        missingAlt,
        totalWithAlt,
        altCoverage,
        descriptiveFilenames,
        missingDimensions,
        noLazyLoading,
        duplicates: duplicates + repeatedAlt,
        score,
        grade,
        largestImages,
        images: uniqueImages.slice(0, 100),
        recommendations: recs,
        cdnDetected,
      },
    });
  } catch (err) {
    return apiError('free-tools/image-seo-analyzer', err);
  }
}
