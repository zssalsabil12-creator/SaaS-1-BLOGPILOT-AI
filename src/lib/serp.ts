/**
 * Raw SERP providers (Serper, DuckDuckGo HTML, SerpAPI).
 *
 * Phase 2 layering: this is the PROVIDER layer, not the API new code should
 * call. Prefer `serp-intelligence.buildSerpIntelligence` (facade with
 * snapshots + AI extraction + caching). Direct provider calls remain for the
 * grandfathered consumers (`analyzer.ts`, two free-tool routes) and for
 * lightweight checks that must not pay the facade's snapshot cost.
 *
 * NOTE: `searchSerpApi` currently has no callers (Serper is the live path,
 * DuckDuckGo the fallback). It is kept as a wired provider option — deleting
 * it would strand SERPAPI_API_KEY holders — not as dead code.
 */
import { z } from 'zod';

export type SerpResult = {
  position: number;
  title?: string;
  link?: string;
  snippet?: string;
  displayed_link?: string;
  favicon?: string;
  rich_snippet?: any;
};

function normalizeOrganicResults(organic: any[], num: number): SerpResult[] {
  return (organic || [])
    .slice(0, num)
    .map((r: any, i: number) => ({
      position: i + 1,
      title: r.title || r.position || '',
      link: r.link || r.url || r.position || '',
      snippet: r.snippet || r.snippet_from_result || r.description || '',
      displayed_link: r.displayed_link || r.domain || undefined,
      favicon: r.favicon || undefined,
      rich_snippet: r.rich_snippet || r.rich_snippet || undefined,
    }));
}

export async function searchSerpApi(query: string, num = 10) {
  const key = process.env.SERPAPI_API_KEY;
  if (!key) {
    throw new Error('SERPAPI_API_KEY not configured in env');
  }
  const params = new URLSearchParams({
    q: query,
    engine: 'google',
    num: String(num),
    api_key: key,
  });

  const url = `https://serpapi.com/search.json?${params.toString()}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36' } });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`SerpAPI error ${res.status}: ${text}`);
  }
  const data = await res.json();

  const organic = (data.organic_results || data.orgicals || data.orgic_results || []) as any[];
  const results = normalizeOrganicResults(organic, num);
  return { raw: data, results };
}

/**
 * serper.dev provider (https://serper.dev). Uses the `SERPER_API_KEY`
 * environment variable. Structured like the classic SERP APIs but with a
 * simpler POST + `X-API-KEY` auth model.
 */
export type SerpLocale = { gl?: string; hl?: string };

export async function searchSerper(query: string, num = 10, locale?: SerpLocale) {
  const key = process.env.SERPER_API_KEY;
  if (!key) {
    throw new Error('SERPER_API_KEY not configured in env');
  }

  const res = await fetch('https://google.serper.dev/search', {
    method: 'POST',
    headers: {
      'X-API-KEY': key,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ q: query, num, gl: (locale?.gl || 'us').toLowerCase(), hl: (locale?.hl || 'en').toLowerCase() }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`serper.dev error ${res.status}: ${await res.text()}`);
  }
  const data = await res.json();
  const organic = (data.organic || []) as any[];
  const results = normalizeOrganicResults(organic, num);
  return { raw: data, results };
}


const autocompleteCandidateSchema = z.union([
  z.string(),
  z.object({
    value: z.string().optional(),
    query: z.string().optional(),
    title: z.string().optional(),
  }).passthrough(),
]);

const autocompleteResponseSchema = z.object({
  suggestions: z.array(autocompleteCandidateSchema).optional(),
  autocomplete: z.array(autocompleteCandidateSchema).optional(),
  results: z.array(autocompleteCandidateSchema).optional(),
}).passthrough();

/**
 * Google autocomplete suggestions via Serper. This returns keyword ideas,
 * not search volume/difficulty; those metrics require a keyword-data provider.
 */
export async function searchSerperAutocomplete(
  query: string,
  num = 8,
  locale: { country?: string; language?: string } = {},
): Promise<string[]> {
  const key = process.env.SERPER_API_KEY;
  if (!key) throw new Error('SERPER_API_KEY not configured in env');

  const res = await fetch('https://google.serper.dev/autocomplete', {
    method: 'POST',
    headers: {
      'X-API-KEY': key,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      q: query.trim().slice(0, 200),
      num: Math.max(1, Math.min(10, Math.floor(num))),
      gl: (locale.country || 'us').toLowerCase(),
      hl: (locale.language || 'en').toLowerCase(),
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Serper autocomplete failed (HTTP ${res.status})`);

  const payload: unknown = await res.json();
  const parsed = autocompleteResponseSchema.safeParse(payload);
  if (!parsed.success) return [];

  const candidates = parsed.data.suggestions ?? parsed.data.autocomplete ?? parsed.data.results ?? [];
  const unique = new Set<string>();
  for (const item of candidates) {
    const value = (typeof item === 'string' ? item : item.value ?? item.query ?? item.title ?? '').trim();
    if (value.length >= 2 && value.length <= 200) unique.add(value);
    if (unique.size >= Math.max(1, Math.min(10, num))) break;
  }
  return [...unique];
}

export async function searchDuckDuckGoHtml(query: string, num = 10, locale?: SerpLocale) {
  const kl = `${(locale?.gl || 'us').toLowerCase()}-${(locale?.hl || 'en').toLowerCase()}`;
  const params = new URLSearchParams({ q: query, kl });
  const url = `https://html.duckduckgo.com/html/?${params.toString()}`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*,*;q=0.8',
      'Accept-Language': `${locale?.hl || 'en'}-${(locale?.gl || 'us').toUpperCase()},${locale?.hl || 'en'};q=0.8`,
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`DuckDuckGo HTML search error ${res.status}: ${text}`);
  }

  const html = await res.text();
  const results: SerpResult[] = [];
  const resultPattern = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;

  while (results.length < num && (match = resultPattern.exec(html))) {
    let link = match[1];
    const title = match[2].replace(/<[^>]+>/g, '').trim();
    if (link.startsWith('//duckduckgo.com/l/?uddg=')) {
      const decoded = decodeURIComponent(link.split('uddg=')[1].split('&')[0]);
      link = decoded;
    }
    const snippetStart = html.indexOf(match[0], match.index);
    let snippet = '';
    if (snippetStart !== -1) {
      const snippetBlock = html.slice(snippetStart, snippetStart + 600);
      const snippetMatch = snippetBlock.match(/<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>/i);
      if (snippetMatch) snippet = snippetMatch[1].replace(/<[^>]+>/g, '').trim();
    }
    if (link && title) {
      results.push({ position: results.length + 1, title, link: link.startsWith('http') ? link : `https:${link}`, snippet });
    }
  }

  return { raw: html, results: results.slice(0, num) };
}
