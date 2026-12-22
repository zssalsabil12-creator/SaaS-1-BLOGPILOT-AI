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

export interface AnchorTextItem {
  href: string;
  text: string;
  internal: boolean;
  category: 'descriptive' | 'generic' | 'branded' | 'image' | 'url';
  wordCount: number;
  hasTitle: boolean;
}

export interface AnchorTextResult {
  url: string;
  total: number;
  internal: number;
  external: number;
  imageAnchors: number;
  imageWithoutAlt: number;
  byCategory: Record<string, number>;
  topHosts: Array<{ host: string; count: number; internal: boolean }>;
  anchors: AnchorTextItem[];
  score: number;
  grade: string;
  recommendations: string[];
}

const MAX_ANCHORS = 60;
const GENERIC_RE =
  /^(click here|read more|here|more|this|link|learn more|details|view|visit (site|website)|go|see more|find out more|continue reading|read on|home|back|next|previous|top|bottom)\.?$/i;

function categorize(text: string, href: string, baseHost: string): AnchorTextItem['category'] {
  if (!text) return 'image';
  if (GENERIC_RE.test(text)) return 'generic';
  if (text === href) return 'url';
  const lowered = text.toLowerCase();
  if (lowered.includes(baseHost.replace('www.', '')) || lowered.replace(/^https?:\/\/(www\.)?/i, '').startsWith(baseHost.replace('www.', ''))) {
    return 'branded';
  }
  return 'descriptive';
}

const SKIP_PREFIXES = ['mailto:', 'tel:', 'sms:', 'javascript:', 'data:', 'ftp:'];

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
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BlogPilotAnchorBot/1.0)', Accept: 'text/html,*/*' },
      signal: AbortSignal.timeout(20000),
    }).catch(() => null);
    if (!res || res.status >= 400) {
      return NextResponse.json({ error: 'Could not fetch the page to analyze its anchor text.' }, { status: 422 });
    }
    const html = (await res.text()).slice(0, 1200000);
    const base = new URL(res.url || parse.data.url);
    const baseHost = base.hostname;

    const anchorRe = /<a\s[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    const seen = new Set<string>();
    const anchors: AnchorTextItem[] = [];
    let m;
    const byCategory: Record<string, number> = {};
    while ((m = anchorRe.exec(html)) && anchors.length < MAX_ANCHORS) {
      let href = (m[1] || '').trim();
      const inner = m[2] || '';
      if (!href || href.startsWith('#') || href.startsWith('?')) continue;
      const lowered = href.toLowerCase();
      if (SKIP_PREFIXES.some((p) => lowered.startsWith(p))) continue;
      try {
        href = new URL(href, base).href;
      } catch { continue; }
      if (seen.has(href)) continue;
      seen.add(href);

      const isImage = /<img\b/i.test(inner);
      let text = '';
      let altEmpty = false;
      if (isImage) {
        const altMatch = inner.match(/alt=["']([^"']*)["']/i);
        text = (altMatch?.[1] || '').trim();
        altEmpty = !text;
      } else {
        text = inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      }

      const internal = new URL(href).hostname === baseHost;
      const wordCount = text ? text.split(/\s+/).length : 0;
      const category = categorize(text, href, baseHost);
      byCategory[category] = (byCategory[category] || 0) + 1;

      anchors.push({
        href,
        text: text.slice(0, 90) || (isImage ? '(image anchor)' : '(link)'),
        internal,
        category,
        wordCount,
        hasTitle: /title=["'][^"']+["']/i.test(m[0]),
      });
    }

    if (anchors.length === 0) {
      return NextResponse.json({ error: 'No HTML anchor links found on this page to analyze.' }, { status: 422 });
    }

    const imageAnchors = anchors.filter((a) => a.category === 'image');
    const imageWithoutAlt = imageAnchors.filter((a) => a.text === '(image anchor)');
    const generic = byCategory.generic || 0;
    const descriptive = byCategory.descriptive || 0;
    const branded = byCategory.branded || 0;
    const total = anchors.length;

    const hostCounts = new Map<string, { count: number; internal: boolean }>();
    for (const a of anchors) {
      const host = new URL(a.href).hostname;
      const cur = hostCounts.get(host) || { count: 0, internal: a.internal };
      cur.count += 1;
      hostCounts.set(host, cur);
    }
    const topHosts = [...hostCounts.entries()]
      .map(([host, v]) => ({ host, count: v.count, internal: v.internal }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    let score = 100;
    const genericRate = (generic / total) * 100;
    const descriptiveRate = ((descriptive + branded) / total) * 100;
    if (genericRate > 0) score -= Math.min(45, Math.round(genericRate * 0.8));
    if (imageWithoutAlt.length > 0) score -= Math.min(20, imageWithoutAlt.length * 3);
    const imageRate = (imageAnchors.length / total) * 100;
    if (imageRate > 40) score -= 10;
    if (total < 5) score -= 15;
    if (descriptiveRate >= 50) score = Math.min(100, score + 5);
    score = Math.max(0, Math.min(100, Math.round(score)));
    const grade = score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : score >= 40 ? 'D' : 'F';

    const recommendations: string[] = [];
    if (generic > 0) {
      recommendations.push(`${generic} of ${total} anchors use bland text such as "click here" or "read more" — replace them with descriptive, keyword-relevant anchor text.`);
    }
    if (imageWithoutAlt.length > 0) {
      recommendations.push(`${imageWithoutAlt.length} image link(s) have no alt text — search engines cannot infer their anchor topic at all.`);
    }
    if (imageRate > 40) {
      recommendations.push(`Over ${Math.round(imageRate)}% of anchors are images — cap image links and prefer descriptive text links for internal navigation.`);
    }
    if (total < 5) {
      recommendations.push('Very few links on the page — this page provides almost no crawl path or link equity. Add at least a few descriptive internal links.');
    }
    if (descriptiveRate < 50) {
      recommendations.push(`Only ${Math.round(descriptiveRate)}% of anchors are descriptive. Aim to make the majority of anchors descriptive so the page ranks for more topical queries.`);
    }
    if (recommendations.length === 0) {
      recommendations.push('Healthy anchor profile — most anchors are descriptive and topical. Monitor it after publishing new content.');
    }

    return NextResponse.json({
      ok: true,
      result: {
        url: res.url || parse.data.url,
        total,
        internal: anchors.filter((a) => a.internal).length,
        external: anchors.filter((a) => !a.internal).length,
        imageAnchors: imageAnchors.length,
        imageWithoutAlt: imageWithoutAlt.length,
        byCategory,
        topHosts,
        anchors,
        score,
        grade,
        recommendations,
      },
    });
  } catch (err) {
    return apiError('free-tools/anchor-text-analyzer', err);
  }
}