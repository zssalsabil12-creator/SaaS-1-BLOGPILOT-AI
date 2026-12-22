import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiError } from '@/lib/api-error';
import { checkRateLimit, RATE_LIMITS, getClientIp } from '@/lib/rate-limit';
import { checkBodySize } from '@/lib/input-limits';
import { searchSerper } from '@/lib/serp';
import { cacheGet, cacheSet, hashKeyParts } from '@/lib/cache';

const bodySchema = z.object({
  domain: z.string().url().max(2048).optional().or(z.literal('').optional()),
  competitors: z.array(z.string().url().max(2048)).min(1).max(3),
  keywords: z.array(z.string().trim().min(2).max(120)).min(1).max(6),
});

export interface KeywordGapRow {
  keyword: string;
  me: { rank: number | null; found: boolean };
  competitors: Array<{ domain: string; rank: number | null; found: boolean }>;
  classification: 'opportunity' | 'shared' | 'clear';
  note: string;
}

export interface KeywordGapResult {
  domain?: string;
  competitorDomains: string[];
  rows: KeywordGapRow[];
  gaps: number;
  shared: number;
  byCompetitor: Array<{ domain: string; wins: number; bestRank: number | null; exampleKeyword: string }>;
  score: number;
  recommendations: string[];
}

const SERP_TTL = Number(process.env.SERP_CACHE_TTL_SEC || 900);

function domainOf(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
}

interface SerpLookup {
  results: Array<{ position: number; link?: string; title?: string; snippet?: string }>;
  available: boolean;
}

async function getSerpCached(query: string): Promise<SerpLookup> {
  const key = `gap:v1:${hashKeyParts(query)}`;
  const cached = await cacheGet<SerpLookup['results']>(key);
  if (cached) return { results: cached, available: true };
  try {
    const res = await searchSerper(query, 10);
    const results = res.results.map((r) => ({ position: r.position, link: r.link, title: r.title, snippet: r.snippet }));
    if (results.length > 0) await cacheSet(key, results, SERP_TTL);
    return { results, available: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'unknown';
    console.warn('[keyword-gap] serper failed for:', query, msg);
    return { results: [], available: false };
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

  const myDomain = parse.data.domain && parse.data.domain.trim() ? domainOf(parse.data.domain) : undefined;
  const competitors = parse.data.competitors.map((c) => domainOf(c));

  try {
    const rows: KeywordGapRow[] = [];
    let dataUnavailable = false;
    for (const kw of parse.data.keywords) {
      const lookup = await getSerpCached(kw);
      if (!lookup.available) dataUnavailable = true;
      const serp = lookup.results;
      const mark = (dom: string) => {
        const hit = serp.find((r) => {
          if (!r.link) return false;
          const d = domainOf(r.link);
          return d === dom || d.endsWith('.' + dom) || dom.endsWith('.' + d);
        });
        return hit ? { rank: hit.position, found: true } : { rank: null, found: false };
      };
      const me = myDomain ? mark(myDomain) : { rank: null, found: false };
      const comps = competitors.map((c) => ({ domain: c, ...mark(c) }));
      const myWin = me.found;
      const compWins = comps.filter((c) => c.found);

      let classification: KeywordGapRow['classification'];
      let note: string;
      if (!lookup.available) {
        // Honest degradation: we could not fetch live ranking data for this
        // keyword, so we must NOT claim a "clear"/"opportunity" verdict.
        classification = 'clear';
        note = 'Live ranking data unavailable for this keyword — could not verify positioning.';
      } else if (!myWin && compWins.length > 0) {
        classification = 'opportunity';
        const ow = compWins.sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))[0];
        note = `${ow.domain} ranks #${ow.rank}${myDomain ? ' and you don\u2019t appear in the top 10' : ''} — great conversion target.`;
      } else if (myWin && compWins.length > 0) {
        classification = 'shared';
        note = `You rank #${me.rank}, sharing the front page with ${compWins.length} listed competitor${compWins.length > 1 ? 's' : ''}.`;
      } else if (myWin) {
        classification = 'clear';
        note = `You rank #${me.rank} with no listed competitor in the top 10.`;
      } else {
        classification = 'clear';
        note = myDomain ? 'Neither you nor the listed competitors appear in the top 10.' : 'No listed competitor appears in the top 10.';
      }

      rows.push({ keyword: kw, me, competitors: comps, classification, note });
    }

    const gaps = rows.filter((r) => r.classification === 'opportunity').length;
    const shared = rows.filter((r) => r.classification === 'shared').length;

    const byCompetitor = competitors.map((dom) => {
      const wins = rows.filter((r) => r.competitors.find((c) => c.domain === dom && c.found));
      const bestRank = wins.length ? Math.min(...wins.map((r) => r.competitors.find((c) => c.domain === dom)?.rank ?? 99)) : null;
      const exampleKeyword = wins[0]?.keyword || '';
      return { domain: dom, wins: wins.length, bestRank, exampleKeyword };
    }).sort((a, b) => b.wins - a.wins);

    const score = rows.length
      ? Math.max(0, Math.min(100, Math.round((gaps / rows.length) * 100 + (rows.length >= 4 ? 5 : 0))))
      : 0;

    const recommendations: string[] = [];
    if (dataUnavailable) {
      recommendations.push('Live SERP data could not be fetched for one or more keywords (provider unavailable or unconfigured). Results are best-effort and cannot confirm ranking gaps. Check SERPER_API_KEY.');
    }
    if (gaps === 0) recommendations.push('No keyword gaps found in this set — try competitor keywords with better ranking strength.');
    else recommendations.push(`${gaps} of ${rows.length} keywords are current gaps — publish or refresh content for these before anything else.`);
    for (const c of byCompetitor) {
      if (c.wins > 0) recommendations.push(`${c.domain} outranks you on ${c.wins} keyword${c.wins > 1 ? 's' : ''}${c.exampleKeyword ? ` (e.g. "${c.exampleKeyword}", best #${c.bestRank})` : ''}. Cross-reference their URL structure and internal links.`);
    }
    if (recommendations.length === 0) recommendations.push('Keep building topical authority — gap analysis rewards fresh, aligned content.');

    return NextResponse.json({
      ok: true,
      dataUnavailable,
      result: {
        domain: myDomain,
        competitorDomains: competitors,
        rows,
        gaps,
        shared,
        byCompetitor,
        score,
        recommendations,
      },
    });
  } catch (err) {
    return apiError('free-tools/keyword-gap-analyzer', err);
  }
}