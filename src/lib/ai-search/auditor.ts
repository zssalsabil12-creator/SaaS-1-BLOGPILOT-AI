import { safeFetch } from '@/lib/safe-fetch';
import { validateFetchUrl } from '@/lib/url-validator';

export type AuditSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export type AuditConfidence = 'high' | 'medium' | 'low';

export interface AuditIssue {
  id: string;
  severity: AuditSeverity;
  area: 'crawl' | 'technical' | 'content' | 'entity' | 'evidence' | 'citation';
  title: string;
  evidence: string;
  why: string;
  impact: string;
  confidence: AuditConfidence;
  fix: string;
}

export interface AiCrawlerCheck {
  token: string;
  label: string;
  purpose: string;
  status: 'allowed' | 'blocked' | 'not-mentioned' | 'unavailable';
  evidence: string;
}

export interface AuditFactor {
  name: string;
  score: number;
  max: number;
  evidence: string[];
}

export interface AiSearchAudit {
  url: string;
  finalUrl: string;
  checkedAt: string;
  http: {
    status: number;
    ok: boolean;
    contentType: string | null;
    redirected: boolean;
    server: string | null;
  };
  crawl: {
    robots: {
      found: boolean;
      status: number | null;
      aiBots: AiCrawlerCheck[];
      sitemapUrls: string[];
    };
    sitemap: { found: boolean; url: string | null; status: number | null };
    indexability: { noindex: boolean; evidence: string[] };
  };
  extraction: {
    title: string | null;
    description: string | null;
    canonical: string | null;
    headings: { h1: string[]; h2: string[]; h3: string[] };
    visibleWords: number;
    links: { internal: number; external: number };
    jsonLdBlocks: number;
    schemaTypes: string[];
    jsSignals: { scriptCount: number; visibleTextLow: boolean; challengeDetected: boolean };
  };
  entity: { names: string[]; consistent: boolean; evidence: string[] };
  evidence: {
    externalReferences: number;
    hasAuthor: boolean;
    hasPublishedDate: boolean;
    hasModifiedDate: boolean;
    hasNumbers: boolean;
    hasCitations: boolean;
    score: number;
  };
  scores: {
    technicalHealth: number;
    aiSearchReadiness: number;
    citationReadiness: number;
  };
  factors: {
    technical: AuditFactor[];
    aiSearch: AuditFactor[];
    citation: AuditFactor[];
  };
  issues: AuditIssue[];
  actions: Array<AuditIssue & { rank: number }>;
  observedAiVisibility: null;
}

interface Resource {
  response: Response;
  body: string;
}

interface RobotsGroup {
  agents: string[];
  rules: Array<{ type: 'allow' | 'disallow'; path: string; line: number }>;
}

export const AI_CRAWLERS = [
  { token: 'OAI-SearchBot', label: 'OpenAI Search', purpose: 'ChatGPT search discovery and retrieval' },
  { token: 'GPTBot', label: 'OpenAI GPT crawler', purpose: 'OpenAI model training crawl' },
  { token: 'ClaudeBot', label: 'Anthropic Claude crawler', purpose: 'Anthropic public-web training crawl' },
  { token: 'Google-Extended', label: 'Google Gemini token', purpose: 'Google-controlled Gemini / Vertex AI content use' },
] as const;

function clamp(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function stripHtml(value: string): string {
  return value
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<template\b[^>]*>[\s\S]*?<\/template>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function wordCount(value: string): number {
  return value.split(/\s+/).filter(Boolean).length;
}

function firstMatch(html: string, pattern: RegExp): string | null {
  const match = html.match(pattern);
  return match?.[1] ? match[1].replace(/\s+/g, ' ').trim() : null;
}

function allMatches(html: string, pattern: RegExp): string[] {
  return [...html.matchAll(pattern)].map((m) => m[1]).filter(Boolean);
}

function resolveUrl(value: string, base: URL): string | null {
  try {
    return new URL(value, base).toString();
  } catch {
    return null;
  }
}

function sameHost(a: string, b: string): boolean {
  try {
    return new URL(a).hostname.replace(/^www\./, '') === new URL(b).hostname.replace(/^www\./, '');
  } catch {
    return true;
  }
}

function extractHeadings(html: string): { h1: string[]; h2: string[]; h3: string[] } {
  const read = (tag: string) =>
    allMatches(html, new RegExp('<' + tag + '\\b[^>]*>([\\s\\S]*?)</' + tag + '>', 'gi'))
      .map(stripHtml)
      .filter(Boolean)
      .slice(0, 25);

  return { h1: read('h1'), h2: read('h2'), h3: read('h3') };
}

function parseSchema(html: string): { blocks: number; types: string[]; names: string[] } {
  const raw = allMatches(html, /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  const types = new Set<string>();
  const names = new Set<string>();

  for (const block of raw) {
    try {
      const parsed: unknown = JSON.parse(block.replace(/<!--[\s\S]*?-->/g, '').trim());
      const nodes: unknown[] =
        Array.isArray(parsed)
          ? parsed
          : parsed &&
              typeof parsed === 'object' &&
              '@graph' in parsed &&
              Array.isArray((parsed as { '@graph'?: unknown })['@graph'])
            ? ((parsed as { '@graph': unknown[] })['@graph'])
            : [parsed];

      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue;
        const record = node as Record<string, unknown>;
        const typeValue = record['@type'];
        const typeList = Array.isArray(typeValue) ? typeValue : [typeValue];

        for (const type of typeList) {
          if (typeof type === 'string' && type.trim()) {
            types.add(type.split('/').pop() || type);
          }
        }

        if (typeof record.name === 'string' && record.name.trim()) names.add(record.name.trim());
        if (typeof record.alternateName === 'string' && record.alternateName.trim()) {
          names.add(record.alternateName.trim());
        }
      }
    } catch {
      // Invalid JSON-LD remains an audit signal, not a fatal error.
    }
  }

  return { blocks: raw.length, types: Array.from(types).slice(0, 30), names: Array.from(names).slice(0, 12) };
}

function parseRobots(text: string): RobotsGroup[] {
  const groups: RobotsGroup[] = [];
  let current: RobotsGroup | null = null;

  text.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) return;

    const pos = line.indexOf(':');
    if (pos < 0) return;

    const key = line.slice(0, pos).trim().toLowerCase();
    const value = line.slice(pos + 1).trim();

    if (key === 'user-agent') {
      if (!current || current.rules.length > 0) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      if (value) current.agents.push(value.toLowerCase());
      return;
    }

    if ((key === 'allow' || key === 'disallow') && current) {
      current.rules.push({
        type: key,
        path: value,
        line: index + 1,
      });
    }
  });

  return groups;
}

function robotsDecision(
  groups: RobotsGroup[],
  token: string,
  path: string,
): { status: AiCrawlerCheck['status']; evidence: string } {
  const lower = token.toLowerCase();
  const exactGroups = groups.filter((g) => g.agents.some((a) => a === lower));
  const wildcardGroups = groups.filter((g) => g.agents.includes('*'));
  const candidates = exactGroups.length > 0 ? exactGroups : wildcardGroups;

  if (candidates.length === 0) {
    return { status: 'not-mentioned', evidence: 'No matching robots.txt group for this crawler.' };
  }

  const rules = candidates.flatMap((g) => g.rules).filter((r) => r.path.length > 0);
  const matching = rules
    .filter((r) => path.startsWith(r.path))
    .sort((a, b) => b.path.length - a.path.length || (a.type === 'allow' ? -1 : 1));

  const winner = matching[0];
  if (!winner) return { status: 'allowed', evidence: 'No matching rule blocks the audited path.' };

  return winner.type === 'disallow'
    ? { status: 'blocked', evidence: 'Blocked by robots.txt line ' + winner.line + ': Disallow: ' + winner.path }
    : { status: 'allowed', evidence: 'Allowed by robots.txt line ' + winner.line + ': Allow: ' + winner.path };
}

export function evaluateAiCrawlerRobots(text: string, path = '/'): AiCrawlerCheck[] {
  const groups = parseRobots(text);
  return AI_CRAWLERS.map((bot) => ({
    ...bot,
    ...robotsDecision(groups, bot.token, path),
  }));
}

async function getResource(url: string, userAgent: string, maxChars = 2_000_000): Promise<Resource | null> {
  const check = await validateFetchUrl(url);
  if (!check.ok) return null;

  try {
    const response = await safeFetch(url, {
      headers: {
        'User-Agent': userAgent,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(20_000),
    });

    return { response, body: (await response.text()).slice(0, maxChars) };
  } catch {
    return null;
  }
}

function weightedScore(factors: AuditFactor[]): number {
  const total = factors.reduce((sum, f) => sum + f.max, 0);
  const value = factors.reduce((sum, f) => sum + f.score, 0);
  return total ? clamp((value / total) * 100) : 0;
}

function rankIssues(issues: AuditIssue[]): Array<AuditIssue & { rank: number }> {
  const rank: Record<AuditSeverity, number> = { critical: 4, high: 3, medium: 2, low: 1, info: 0 };

  return issues
    .slice()
    .sort((a, b) => rank[b.severity] - rank[a.severity])
    .slice(0, 12)
    .map((issue, index) => ({ ...issue, rank: index + 1 }));
}

export async function auditAiSearch(urlInput: string): Promise<AiSearchAudit> {
  const parsed = new URL(urlInput);
  parsed.hash = '';
  const url = parsed.toString();

  const validation = await validateFetchUrl(url);
  if (!validation.ok) throw new Error(validation.error || 'URL cannot be fetched safely.');

  const page = await getResource(url, 'Mozilla/5.0 (compatible; BlogPilotAuditBot/1.0)');
  if (!page) throw new Error('The page could not be fetched.');

  const finalUrl = page.response.url || url;
  const base = new URL(finalUrl);
  const visible = stripHtml(page.body);
  const words = wordCount(visible);
  const headings = extractHeadings(page.body);
  const schema = parseSchema(page.body);

  const rawLinks = allMatches(page.body, /<a\b[^>]*href=["']([^"']+)["']/gi)
    .map((href) => resolveUrl(href, base))
    .filter((value): value is string => !!value);

  const internalLinks = rawLinks.filter((href) => sameHost(href, finalUrl)).length;
  const externalLinks = rawLinks.length - internalLinks;
  const externalReferences = rawLinks.filter(
    (href) => !sameHost(href, finalUrl) && !/\/api\/aff\//i.test(href),
  );

  const title = firstMatch(page.body, /<title[^>]*>([\s\S]*?)<\/title>/i);
  const description =
    firstMatch(page.body, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) ||
    firstMatch(page.body, /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);

  const canonical =
    firstMatch(page.body, /<link[^>]+rel=["'][^"']*canonical[^"']*["'][^>]+href=["']([^"']+)["']/i) ||
    firstMatch(page.body, /<link[^>]+href=["']([^"']+)["'][^>]+rel=["'][^"']*canonical[^"']*["']/i);

  const robotsMeta = [
    firstMatch(page.body, /<meta[^>]+name=["']robots["'][^>]+content=["']([^"']+)["']/i),
    firstMatch(page.body, /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']robots["']/i),
  ]
    .filter((x): x is string => !!x)
    .join(', ');

  const xRobots = page.response.headers.get('x-robots-tag') || '';
  const noindexEvidence = [robotsMeta, xRobots].filter((value) => /\bnoindex\b/i.test(value));

  const author =
    !!firstMatch(page.body, /<meta[^>]+name=["']author["'][^>]+content=["']([^"']+)["']/i) ||
    /"author"\s*:/i.test(page.body);

  const hasPublishedDate = /datePublished\s*["']?\s*:\s*["'][^"']+/i.test(page.body);
  const hasModifiedDate = /dateModified\s*["']?\s*:\s*["'][^"']+/i.test(page.body);
  const hasNumbers = /\b\d+(?:\.\d+)?%|\$\s?\d[\d,.]*|\b20\d{2}\b/.test(visible);
  const faq = /\bfaq\b|frequently asked questions/i.test(visible);
  const definitionLike =
    /\b(is defined as|refers to|means|is a\s+[a-z][^.!?]{3,70})\b/i.test(visible.slice(0, 1800));
  const questionHeadings = headings.h2.concat(headings.h3).filter((h) =>
    /^(what|why|how|when|can|does|is|are|should|which)\b/i.test(h),
  ).length;

  const scriptCount = (page.body.match(/<script\b/gi) || []).length;
  const challengeDetected = /verify you are human|checking your browser|enable javascript and cookies|captcha/i.test(visible);
  const visibleTextLow = words < 120;

  const robots = await getResource(base.origin + '/robots.txt', 'Mozilla/5.0 (compatible; BlogPilotAuditBot/1.0)', 150_000);
  const aiBots = robots
    ? evaluateAiCrawlerRobots(robots.body, base.pathname || '/')
    : AI_CRAWLERS.map((bot) => ({ ...bot, status: 'unavailable' as const, evidence: 'robots.txt could not be fetched.' }));

  const robotSitemaps = robots ? allMatches(robots.body, /^sitemap\s*:\s*(\S+)/gim) : [];
  const sitemapCandidates = Array.from(
    new Set([ ...robotSitemaps, base.origin + '/sitemap.xml', base.origin + '/sitemap_index.xml' ]),
  ).slice(0, 8);

  let sitemap: AiSearchAudit['crawl']['sitemap'] = { found: false, url: null, status: null };

  for (const candidate of sitemapCandidates) {
    const resource = await getResource(
      candidate,
      'Mozilla/5.0 (compatible; BlogPilotAuditBot/1.0)',
      100_000,
    );

    if (
      resource &&
      resource.response.status >= 200 &&
      resource.response.status < 400 &&
      /(?:xml|text)/i.test(resource.response.headers.get('content-type') || '') &&
      /<(?:urlset|sitemapindex)\b/i.test(resource.body)
    ) {
      sitemap = { found: true, url: candidate, status: resource.response.status };
      break;
    }
  }

  const identityNames = [
    firstMatch(page.body, /<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)["']/i),
    ...schema.names,
  ]
    .filter((value): value is string => !!value)
    .map((value) => value.trim())
    .filter(Boolean);

  const uniqueIdentityNames = Array.from(new Set(identityNames.map((x) => x.toLowerCase())));
  const entityConsistent = uniqueIdentityNames.length <= 1;
  const entityEvidence =
    identityNames.length === 0
      ? ['No explicit site/entity name was found in Open Graph or JSON-LD.']
      : entityConsistent
        ? ['Consistent entity signal: ' + identityNames[0]]
        : ['Conflicting entity names: ' + Array.from(new Set(identityNames)).join(' · ')];

  const evidenceScore = clamp(
    (externalReferences.length > 0 ? 25 : 0) +
      (externalReferences.length >= 2 ? 15 : externalReferences.length === 1 ? 8 : 0) +
      (author ? 15 : 0) +
      (hasPublishedDate ? 10 : 0) +
      (hasModifiedDate ? 10 : 0) +
      (hasNumbers ? 10 : 0) +
      (words >= 500 ? 15 : visibleTextLow ? 0 : 8),
  );

  const technical: AuditFactor[] = [
    { name: 'HTTPS', score: base.protocol === 'https:' ? 15 : 0, max: 15, evidence: [base.protocol === 'https:' ? 'Secure HTTPS URL.' : 'Audited URL is not HTTPS.'] },
    { name: 'HTTP access', score: page.response.ok ? 20 : 0, max: 20, evidence: ['HTTP ' + page.response.status + (page.response.ok ? ' — successful response.' : ' — not successful.')] },
    { name: 'Indexability', score: noindexEvidence.length === 0 ? 15 : 0, max: 15, evidence: noindexEvidence.length ? noindexEvidence : ['No noindex signal detected.'] },
    { name: 'Canonical', score: canonical ? 10 : 0, max: 10, evidence: [canonical ? 'Canonical: ' + canonical : 'No rel=canonical detected.'] },
    { name: 'Extractable text', score: words >= 250 ? 10 : 4, max: 10, evidence: ['About ' + words.toLocaleString() + ' visible words were extracted from raw HTML.'] },
    { name: 'robots.txt', score: robots ? 10 : 0, max: 10, evidence: [robots ? 'robots.txt returned HTTP ' + robots.response.status + '.' : 'robots.txt was not reachable.'] },
    { name: 'XML sitemap', score: sitemap.found ? 10 : 0, max: 10, evidence: [sitemap.found ? 'Valid sitemap: ' + sitemap.url : 'No valid XML sitemap discovered.'] },
    { name: 'Script accessibility', score: challengeDetected || (visibleTextLow && scriptCount >= 12) ? 0 : 10, max: 10, evidence: [challengeDetected ? 'Browser/CAPTCHA challenge detected.' : scriptCount + ' script block(s); visible text is ' + (visibleTextLow ? 'low.' : 'present.')] },
  ];

  const allowedBots = aiBots.filter((bot) => bot.status === 'allowed').length;
  const blockedBots = aiBots.filter((bot) => bot.status === 'blocked').length;

  const aiSearch: AuditFactor[] = [
    { name: 'AI crawler access', score: clamp((allowedBots / AI_CRAWLERS.length) * 25 + (blockedBots === 0 ? 5 : 0)), max: 30, evidence: aiBots.map((bot) => bot.label + ': ' + bot.status + '.') },
    { name: 'Indexability', score: noindexEvidence.length === 0 ? 20 : 0, max: 20, evidence: noindexEvidence.length ? noindexEvidence : ['No noindex restriction observed.'] },
    { name: 'Extractability', score: visibleTextLow ? 5 : 20, max: 20, evidence: [words.toLocaleString() + ' visible words in server-delivered HTML.'] },
    { name: 'Semantic structure', score: Math.min(20, (headings.h1.length === 1 ? 8 : headings.h1.length > 0 ? 5 : 0) + Math.min(6, headings.h2.length * 2) + (schema.blocks > 0 ? 6 : 0)), max: 20, evidence: [headings.h1.length + ' H1, ' + headings.h2.length + ' H2, ' + schema.blocks + ' JSON-LD block(s).'] },
    { name: 'Entity clarity', score: entityConsistent && identityNames.length > 0 ? 10 : entityConsistent ? 5 : 0, max: 10, evidence: entityEvidence },
  ];

  const citation: AuditFactor[] = [
    { name: 'Answerability', score: Math.min(20, Math.round((((definitionLike ? 55 : 20) + Math.min(45, questionHeadings * 15)) / 100) * 20)), max: 20, evidence: [(definitionLike ? 'Definition-like opening.' : 'No definition-like opening.') + ' ' + questionHeadings + ' question-style heading(s).'] },
    { name: 'Evidence', score: Math.round((evidenceScore / 100) * 20), max: 20, evidence: [externalReferences.length + ' external references; author ' + (author ? 'present' : 'not detected') + '; dates ' + (hasPublishedDate || hasModifiedDate ? 'present' : 'not detected') + '.'] },
    { name: 'Structure', score: Math.min(20, Math.round((((headings.h2.length > 0 ? 40 : 0) + Math.min(30, headings.h2.length * 5) + (faq ? 15 : 0) + (/<(?:table|ol|ul)\b/i.test(page.body) ? 15 : 0)) / 100) * 20)), max: 20, evidence: [headings.h2.length + ' H2 section(s); FAQ ' + (faq ? 'detected' : 'not detected') + '.'] },
    { name: 'Source traceability', score: externalReferences.length >= 2 ? 15 : externalReferences.length === 1 ? 8 : 0, max: 15, evidence: [externalReferences.length ? 'External source links are present.' : 'No external source links detected.'] },
    { name: 'Freshness', score: hasPublishedDate || hasModifiedDate ? 10 : 0, max: 10, evidence: [hasPublishedDate || hasModifiedDate ? 'Publication/update metadata detected.' : 'No publication/update metadata detected.'] },
    { name: 'Entity context', score: entityConsistent && identityNames.length > 0 ? 15 : 6, max: 15, evidence: entityEvidence },
  ];

  const issues: AuditIssue[] = [];
  const add = (issue: AuditIssue) => issues.push(issue);

  if (base.protocol !== 'https:') {
    add({ id: 'https', severity: 'high', area: 'technical', title: 'Use HTTPS', evidence: 'The audited URL uses ' + base.protocol, why: 'Secure delivery is a baseline trust and transport requirement.', impact: 'Creates security and canonicalization friction.', confidence: 'high', fix: 'Serve the preferred URL over HTTPS and redirect HTTP to HTTPS.' });
  }

  if (!page.response.ok) {
    add({ id: 'http-status', severity: 'critical', area: 'crawl', title: 'Page is not returning a successful response', evidence: 'HTTP ' + page.response.status + '.', why: 'A crawler cannot reliably extract a page that fails at fetch time.', impact: 'Directly blocks discovery and extraction of this URL.', confidence: 'high', fix: 'Resolve server, CDN, WAF, redirect, or authorization errors and retest.' });
  }

  if (noindexEvidence.length) {
    add({ id: 'noindex', severity: 'critical', area: 'crawl', title: 'Page is marked noindex', evidence: noindexEvidence.join(' · '), why: 'Compatible crawlers use noindex as a directive to exclude the page from indexes.', impact: 'Can prevent the page from appearing as a search source.', confidence: 'high', fix: 'Remove noindex when the page is intended to be discoverable.' });
  }

  if (!canonical) {
    add({ id: 'canonical', severity: 'medium', area: 'technical', title: 'Canonical URL is missing', evidence: 'No rel=canonical element detected.', why: 'Canonical signals reduce duplicate-URL ambiguity.', impact: 'Creates avoidable URL ambiguity.', confidence: 'high', fix: 'Add one absolute canonical link to the preferred URL.' });
  }

  if (!robots) {
    add({ id: 'robots-missing', severity: 'medium', area: 'crawl', title: 'robots.txt is unavailable', evidence: base.origin + '/robots.txt could not be fetched.', why: 'Crawl policy cannot be verified when the file is unavailable.', impact: 'Reduces observability of crawler access rules.', confidence: 'medium', fix: 'Publish a valid robots.txt at the site root.' });
  }

  for (const bot of aiBots.filter((item) => item.status === 'blocked')) {
    add({
      id: 'bot-' + bot.token.toLowerCase(),
      severity: bot.token === 'OAI-SearchBot' ? 'high' : 'medium',
      area: 'crawl',
      title: bot.label + ' is blocked',
      evidence: bot.evidence,
      why: bot.purpose + '.',
      impact: 'The related AI product may be unable to crawl this content.',
      confidence: 'high',
      fix: 'Review robots.txt and allow ' + bot.token + ' when you intend this crawler to access the audited content.',
    });
  }

  if (!sitemap.found) {
    add({ id: 'sitemap', severity: 'medium', area: 'crawl', title: 'No valid XML sitemap was found', evidence: 'Checked robots.txt Sitemap directives and common sitemap.xml locations.', why: 'A sitemap provides a discoverable list of important URLs.', impact: 'Can make discovery less reliable on larger sites.', confidence: 'high', fix: 'Publish an XML sitemap and reference it from robots.txt.' });
  }

  if (challengeDetected || (visibleTextLow && scriptCount >= 12)) {
    add({ id: 'js-extraction', severity: 'high', area: 'technical', title: 'Raw HTML may be difficult to extract', evidence: challengeDetected ? 'Browser/CAPTCHA challenge detected.' : scriptCount + ' script blocks with only about ' + words + ' visible words.', why: 'Fetchers need primary content in accessible HTML without a blocked interactive challenge.', impact: 'Important content may be unavailable to non-rendered fetchers.', confidence: challengeDetected ? 'high' : 'medium', fix: 'Server-render primary content, reduce blocking challenges, and verify the HTML response contains the page text.' });
  }

  if (schema.blocks === 0) {
    add({ id: 'schema', severity: 'medium', area: 'entity', title: 'No JSON-LD structured data detected', evidence: 'No application/ld+json block was found.', why: 'Structured data gives machines explicit page and entity context.', impact: 'Increases dependence on unstructured interpretation.', confidence: 'high', fix: 'Add valid JSON-LD for the page type and Organization/WebSite identity where appropriate.' });
  }

  if (!entityConsistent || identityNames.length === 0) {
    add({ id: 'entity', severity: entityConsistent ? 'medium' : 'high', area: 'entity', title: entityConsistent ? 'Entity identity is under-specified' : 'Entity identity signals conflict', evidence: entityEvidence.join(' '), why: 'Consistent naming helps systems resolve one source identity.', impact: 'Can weaken entity disambiguation and provenance.', confidence: identityNames.length > 1 ? 'high' : 'medium', fix: 'Use one canonical brand/entity name across Open Graph, visible brand copy, and Organization/WebSite JSON-LD.' });
  }

  if (!externalReferences.length) {
    add({ id: 'evidence', severity: 'high', area: 'evidence', title: 'Evidence traceability is weak', evidence: 'No external reference links were detected.', why: 'Source-linked claims are easier to verify.', impact: 'Reduces confidence in factual claims and citation readiness.', confidence: 'high', fix: 'Link important factual claims to authoritative primary or first-party sources.' });
  }

  if (!author) {
    add({ id: 'author', severity: 'low', area: 'evidence', title: 'Author attribution is not explicit', evidence: 'No explicit author signal was detected.', why: 'Clear authorship improves provenance context for editorial content.', impact: 'Weakens provenance signals.', confidence: 'medium', fix: 'Expose the responsible author and connect it to Person/author structured data where appropriate.' });
  }

  if (!hasPublishedDate && !hasModifiedDate) {
    add({ id: 'freshness', severity: 'low', area: 'evidence', title: 'Publication/update date is not explicit', evidence: 'No datePublished/dateModified signal was detected.', why: 'Explicit dates make freshness easier to evaluate.', impact: 'Makes time-sensitive claims harder to contextualize.', confidence: 'medium', fix: 'Expose accurate publication and update dates for editorial content.' });
  }

  const sortedIssues = issues.sort((a, b) => {
    const order: Record<AuditSeverity, number> = { critical: 4, high: 3, medium: 2, low: 1, info: 0 };
    return order[b.severity] - order[a.severity];
  });

  return {
    url,
    finalUrl,
    checkedAt: new Date().toISOString(),
    http: {
      status: page.response.status,
      ok: page.response.ok,
      contentType: page.response.headers.get('content-type'),
      redirected: page.response.redirected || finalUrl !== url,
      server: page.response.headers.get('server'),
    },
    crawl: {
      robots: {
        found: !!robots,
        status: robots ? robots.response.status : null,
        aiBots,
        sitemapUrls: robotSitemaps,
      },
      sitemap,
      indexability: {
        noindex: noindexEvidence.length > 0,
        evidence: noindexEvidence.length ? noindexEvidence : ['No noindex signal detected.'],
      },
    },
    extraction: {
      title,
      description,
      canonical,
      headings,
      visibleWords: words,
      links: { internal: internalLinks, external: externalLinks },
      jsonLdBlocks: schema.blocks,
      schemaTypes: schema.types,
      jsSignals: { scriptCount, visibleTextLow, challengeDetected },
    },
    entity: {
      names: Array.from(new Set(identityNames)),
      consistent: entityConsistent,
      evidence: entityEvidence,
    },
    evidence: {
      externalReferences: externalReferences.length,
      hasAuthor: author,
      hasPublishedDate,
      hasModifiedDate,
      hasNumbers,
      hasCitations: externalReferences.length > 0,
      score: evidenceScore,
    },
    scores: {
      technicalHealth: weightedScore(technical),
      aiSearchReadiness: weightedScore(aiSearch),
      citationReadiness: weightedScore(citation),
    },
    factors: { technical, aiSearch, citation },
    issues: sortedIssues,
    actions: rankIssues(sortedIssues),
    observedAiVisibility: null,
  };
}
