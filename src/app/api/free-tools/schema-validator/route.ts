import { NextResponse } from 'next/server';
import { z } from 'zod';
import { validateFetchUrl } from '@/lib/url-validator';
import { safeFetch } from '@/lib/safe-fetch';
import { apiError } from '@/lib/api-error';
import { checkRateLimit, RATE_LIMITS, getClientIp } from '@/lib/rate-limit';
import { checkBodySize, checkTextLength, checkUrlLength } from '@/lib/input-limits';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';

const bodySchema = z.object({
  inputType: z.enum(['url', 'code']),
  url: z.string().url().max(2048).optional(),
  code: z.string().max(200000).optional(),
});

export interface SchemaIssue {
  level: 'error' | 'warning' | 'info';
  message: string;
}

export interface SchemaEntry {
  raw: string;
  types: string[];
  issueCount: number;
  issues: SchemaIssue[];
  richResultHint?: string;
}

export interface SchemaValidatorResult {
  mode: 'url' | 'code';
  source?: string;
  blocks: number;
  parsed: number;
  entries: SchemaEntry[];
  errors: number;
  warnings: number;
  infos: number;
  pass: boolean;
  score: number;
}

const REQUIRED_FIELDS: Record<string, string[]> = {
  Article: ['headline', 'author', 'datePublished'],
  BlogPosting: ['headline', 'author', 'datePublished'],
  NewsArticle: ['headline', 'author', 'datePublished'],
  Product: ['name'],
  Organization: ['name'],
  Person: ['name'],
  WebPage: ['name'],
  FAQPage: ['mainEntity'],
  BreadcrumbList: ['itemListElement'],
  Review: ['itemReviewed', 'reviewRating'],
  Event: ['name', 'startDate'],
  Recipe: ['name'],
  VideoObject: ['name', 'thumbnailUrl'],
  Course: ['name', 'provider'],
  JobPosting: ['title', 'hiringOrganization', 'datePosted'],
  SoftwareApplication: ['name', 'applicationCategory'],
  LocalBusiness: ['name'],
};

const RICH_RESULTS: Record<string, string> = {
  FAQPage: 'FAQ rich result',
  Recipe: 'Recipe rich result',
  Product: 'Product / review rich result',
  Review: 'Review star rating',
  BreadcrumbList: 'Breadcrumb rich result',
  Event: 'Event rich result',
  Course: 'Course rich result',
  JobPosting: 'Job posting rich result',
  Article: 'Article / news article',
  BlogPosting: 'Article',
  VideoObject: 'Video rich result',
  HowTo: 'How-to rich result',
  SoftwareApplication: 'Software app rich result',
};

/** Resolves the effective @type name(s) from a schema node, ignoring arrays of "@graph". */
function extractTypes(node: any): string[] {
  const t = node?.['@type'];
  const uris = Array.isArray(t) ? t : [t];
  return uris
    .filter(Boolean)
    .map((u: any) => String(u).split('/').pop()?.split('#').pop() || '')
    .filter(Boolean);
}

function validateNode(node: any, path: string, issues: SchemaIssue[]): void {
  const types = extractTypes(node);
  if (types.length === 0) {
    issues.push({ level: 'error', message: `${path}: missing or empty @type.` });
    return;
  }
  for (const type of types) {
    const required = REQUIRED_FIELDS[type];
    if (required) {
      for (const field of required) {
        const val = node[field];
        if (val === undefined || val === null || (typeof val === 'string' && val.trim() === '')) {
          issues.push({ level: 'error', message: `${path}: ${type} is missing required property "${field}".` });
        }
      }
    }
    if (node['@id'] === undefined) {
      issues.push({ level: 'info', message: `${path}: no "@id" — add a canonical URI for better entity deduplication.` });
    }
  }
  // Recurse into known collection slots.
  for (const key of ['mainEntity', 'itemListElement', 'author', 'publisher', 'review', 'aggregateRating', 'offers', 'acceptedAnswer', 'suggestedAnswer', 'breadcrumb']) {
    const child = node[key];
    if (Array.isArray(child)) {
      child.forEach((c, i) => { if (c && typeof c === 'object') validateNode(c, `${path}.${key}[${i}]`, issues); });
    } else if (child && typeof child === 'object') {
      validateNode(child, `${path}.${key}`, issues);
    }
  }
}

function validateJsonLd(raw: string, label: string): SchemaEntry | null {
  const issues: SchemaIssue[] = [];
  let parsed: any;
  try {
    parsed = JSON.parse(raw);
  } catch (e) {
    issues.push({ level: 'error', message: `${label}: JSON parse error — ${getErrorMessage(e, 'invalid JSON')}.` });
    return { raw, types: [], issueCount: 1, issues, richResultHint: undefined };
  }

  const root = Array.isArray(parsed) ? parsed : [parsed];
  const types: string[] = [];
  const hints = new Set<string>();
  for (const node of root as any[]) {
    if (!node || typeof node !== 'object') {
      issues.push({ level: 'error', message: `${label}: top-level entry is not an object.` });
      continue;
    }
    const ctx = node['@context'];
    if (!ctx || (typeof ctx === 'string' && !String(ctx).includes('schema.org'))) {
      issues.push({ level: 'error', message: `${label}: invalid or missing "@context" (expected http(s)://schema.org).` });
    }
    if (node['@graph']) {
      for (const sub of node['@graph']) {
        if (sub && typeof sub === 'object') {
          validateNode(sub, `${label}.@graph[]`, issues);
          extractTypes(sub).forEach((t) => types.push(t));
          const hint = RICH_RESULTS[extractTypes(sub)[0]];
          if (hint) hints.add(hint);
        }
      }
    } else {
      validateNode(node, label, issues);
      extractTypes(node).forEach((t) => types.push(t));
      const hint = RICH_RESULTS[extractTypes(node)[0]];
      if (hint) hints.add(hint);
    }
  }
  const uniqueTypes = [...new Set(types)];
  if (types.length === 0) issues.push({ level: 'error', message: `${label}: no @type found in any node.` });
  return {
    raw,
    types: uniqueTypes,
    issueCount: issues.length,
    issues,
    richResultHint: hints.size > 0 ? [...hints].join(', ') : undefined,
  };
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

  let html = '';
  let url: string | undefined;
  let codeInput = '';

  try {
    if (parse.data.inputType === 'url') {
      if (!parse.data.url) return NextResponse.json({ error: 'A URL is required for URL mode.' }, { status: 400 });
      const urlCheck = await validateFetchUrl(parse.data.url);
      if (!urlCheck.ok) return NextResponse.json({ error: urlCheck.error }, { status: 400 });
      const urlSize = checkUrlLength(parse.data.url);
      if (!urlSize.ok) return NextResponse.json({ ok: false, error: urlSize.error }, { status: 413 });
      url = parse.data.url;
      const res = await safeFetch(parse.data.url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BlogPilotSchemaBot/1.0)', Accept: 'text/html,*/*' },
        signal: AbortSignal.timeout(20000),
      }).catch(() => null);
      if (!res || res.status >= 400) {
        return NextResponse.json({ error: 'Could not fetch the URL for schema extraction.' }, { status: 422 });
      }
      html = (await res.text()).slice(0, 2000000);
    } else {
      if (!parse.data.code) return NextResponse.json({ error: 'Schema code is required for code mode.' }, { status: 400 });
      const lenCheck = checkTextLength(parse.data.code);
      if (!lenCheck.ok) return NextResponse.json({ ok: false, error: lenCheck.error }, { status: 413 });
      codeInput = parse.data.code;
    }

    const blocksRegex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
    let rawBlocks: string[] = [];
    if (parse.data.inputType === 'url') {
      let m;
      while ((m = blocksRegex.exec(html))) {
        const raw = m[1].replace(/<!--[\s\S]*?-->/g, '').trim();
        if (raw) rawBlocks.push(raw);
      }
      if (rawBlocks.length === 0) {
        return NextResponse.json({ error: 'No JSON-LD schema found on the page (no application/ld+json script tags).' }, { status: 422 });
      }
    } else {
      rawBlocks = [codeInput.trim()];
    }

    const entries: SchemaEntry[] = rawBlocks
      .map((raw, i) => validateJsonLd(raw, parse.data.inputType === 'url' ? `script#${i + 1}` : 'input'))
      .filter((e): e is SchemaEntry => e !== null);

    let errors = 0, warnings = 0, infos = 0;
    for (const e of entries) {
      for (const i of e.issues) {
        if (i.level === 'error') errors++;
        else if (i.level === 'warning') warnings++;
        else infos++;
      }
    }
    const parsed = entries.filter((e) => e.types.length > 0).length;
    const pass = errors === 0;
    const score = Math.max(0, Math.min(100, Math.round(100 - (errors * 15 + warnings * 4))));

    return NextResponse.json({
      ok: true,
      result: {
        mode: parse.data.inputType,
        source: url,
        blocks: rawBlocks.length,
        parsed,
        entries,
        errors,
        warnings,
        infos,
        pass,
        score,
      },
    });
  } catch (err) {
    return apiError('free-tools/schema-validator', err);
  }
}