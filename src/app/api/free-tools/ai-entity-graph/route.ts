import { NextResponse } from 'next/server';
import { z } from 'zod';
import { validateFetchUrl } from '@/lib/url-validator';
import { safeFetch } from '@/lib/safe-fetch';
import { apiError } from '@/lib/api-error';
import { checkRateLimit, RATE_LIMITS, getClientIp } from '@/lib/rate-limit';
import { checkTextLength, checkUrlLength, checkBodySize } from '@/lib/input-limits';
import { generateTextChecked, isGeminiConfigured, isOpenRouterConfigured } from '@/lib/gemini';
import { AIUnavailableError } from '@/lib/ai/errors';
import type { AiUsageContext } from '@/lib/ai/types';

const bodySchema = z
  .object({
    text: z.string().optional(),
    url: z.string().url().max(2048).optional(),
  })
  .refine((b) => (b.text ? true : !!b.url) && !(b.text && b.url), {
    message: 'Provide either text or url, not both.',
  });

export interface EntityNode {
  name: string;
  type: string;
  mentions: number;
}

export interface EntityEdge {
  source: string;
  relation: string;
  target: string;
  count: number;
}

export interface EntityGraphResult {
  entities: EntityNode[];
  edges: EntityEdge[];
  totalRelations: number;
  providersUsed: string[];
  samplesAnalyzed: number;
  source: 'text' | 'url';
  recommendations: string[];
}

interface RawTriple {
  source?: string;
  sourceType?: string;
  relation?: string;
  target?: string;
  targetType?: string;
}

const CHUNK_SIZE = 6000;
const CHUNK_OVERLAP = 400;
const EXPECTED_TYPES = new Set(['Person', 'Organization', 'Topic', 'Place', 'Product', 'Other']);

function extractMainText(html: string): string {
  const noScript = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const text = noScript
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text;
}

function chunkText(text: string): string[] {
  if (text.length <= CHUNK_SIZE) return [text];
  const chunks: string[] = [];
  let i = 0;
  while (i < text.length) {
    chunks.push(text.slice(i, i + CHUNK_SIZE));
    i += CHUNK_SIZE - CHUNK_OVERLAP;
  }
  return chunks;
}

function parseTriples(raw: string | undefined | null): RawTriple[] {
  if (!raw?.trim()) return [];

  const cleaned = raw.trim()
    .replace(/^\x60{3}(?:json)?\s*/i, '')
    .replace(/\s*\x60{3}$/i, '')
    .trim();
  const candidates = [cleaned];
  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start >= 0 && end > start) candidates.push(cleaned.slice(start, end + 1));

  for (const candidate of [...new Set(candidates)]) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      const arrays: unknown[][] = [];
      if (Array.isArray(parsed)) arrays.push(parsed);
      else if (parsed && typeof parsed === 'object') {
        const record = parsed as Record<string, unknown>;
        for (const key of ['triples', 'relations', 'edges', 'results', 'data']) {
          if (Array.isArray(record[key])) arrays.push(record[key] as unknown[]);
        }
      }

      for (const items of arrays) {
        const normalized: RawTriple[] = [];
        for (const item of items) {
          if (!item || typeof item !== 'object') continue;
          const value = item as Record<string, unknown>;
          const source = value.source ?? value.subject ?? value.from ?? value.head;
          const target = value.target ?? value.object ?? value.to ?? value.tail;
          const relation = value.relation ?? value.predicate ?? value.label;
          if (typeof source !== 'string' || typeof target !== 'string' || typeof relation !== 'string') continue;
          normalized.push({
            source,
            sourceType: typeof (value.sourceType ?? value.subjectType) === 'string'
              ? String(value.sourceType ?? value.subjectType) : 'Other',
            relation,
            target,
            targetType: typeof (value.targetType ?? value.objectType) === 'string'
              ? String(value.targetType ?? value.objectType) : 'Other',
          });
        }
        if (normalized.length) return normalized;
      }
    } catch {
      // Try the next candidate; model responses may contain a short preamble.
    }
  }
  return [];
}

async function extractChunk(chunk: string, usageContext: AiUsageContext): Promise<{ triples: RawTriple[]; model: string }> {
  const prompt =
    `Extract the defining entities and the semantic relations between them from the text below. ` +
    `Return ONLY a JSON array (no commentary, no markdown) of up to 30 objects, each shaped exactly: ` +
    `{"source":"Entity A","sourceType":"Person|Organization|Topic|Place|Product|Other","relation":"short verb phrase, lowercase, e.g. \\"works at\\" or \\"founded\\" or \\"is about\\"","target":"Entity B","targetType":"Person|Organization|Topic|Place|Product|Other"}. ` +
    `Make sure to include the article's main subject as a source or target entity. ` +
    `Skip generic fillers like "the article", "this text", or "the author".\n\nTEXT:\n${chunk}`;
  const out = await generateTextChecked(prompt, 900, usageContext);
  const triples = parseTriples(out.text);
  if (triples.length) return { triples, model: out.model };

  // Retry once when a provider ignored the strict JSON format. The conversion
  // is constrained to facts already present in the model response.
  const repairPrompt =
    'Convert the AI response below into a valid JSON array of entity relations. ' +
    'Return ONLY an array of objects with source, sourceType, relation, target, targetType. ' +
    'Use only entities and relations explicitly supported by the response; do not invent any. ' +
    'If no supported relation exists, return [].\n\nAI RESPONSE:\n' + out.text;
  const repaired = await generateTextChecked(repairPrompt, 900, usageContext);
  return { triples: parseTriples(repaired.text), model: repaired.model || out.model };
}

const cleanName = (s: string) => s.trim().replace(/\s+/g, ' ').slice(0, 120);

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

  const aiConfigured = isGeminiConfigured() || isOpenRouterConfigured();
  if (!aiConfigured) {
    return NextResponse.json(
      { ok: false, error: 'AI entity extraction is not configured yet. Enable at least one AI provider to use this tool.' },
      { status: 503 },
    );
  }

  try {
    let text = parse.data.text ? parse.data.text.trim() : '';
    let source: 'text' | 'url' = text ? 'text' : 'url';

    if (!text && parse.data.url) {
      const urlCheck = await validateFetchUrl(parse.data.url);
      if (!urlCheck.ok) return NextResponse.json({ error: urlCheck.error }, { status: 400 });
      const urlSize = checkUrlLength(parse.data.url);
      if (!urlSize.ok) return NextResponse.json({ ok: false, error: urlSize.error }, { status: 413 });

      const res = await safeFetch(parse.data.url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BlogPilotEntityBot/1.0)', Accept: 'text/html,*/*' },
        signal: AbortSignal.timeout(20000),
      }).catch(() => null);
      if (!res || res.status >= 400) {
        return NextResponse.json({ error: 'Could not fetch the page to extract its content.' }, { status: 422 });
      }
      text = extractMainText((await res.text()).slice(0, 1500000)).slice(0, 24000);
      if (!text) return NextResponse.json({ error: 'No readable text found on that page.' }, { status: 422 });
    }

    const limit = checkTextLength(text);
    if (!limit.ok) return NextResponse.json({ ok: false, error: limit.error }, { status: 413 });

    const usageContext: AiUsageContext = {
      operation: 'free_tool_ai_entity_graph',
      source: 'free-tool',
      freeAiRateLimitKey: `free-ai:${ip}`,
    };
    const chunks = chunkText(text.slice(0, 20000));
    const parsedChunks: RawTriple[][] = [];
    const providers = new Set<string>();
    let failedSamples = 0;
    for (const chunk of chunks) {
      try {
        const { triples, model } = await extractChunk(chunk, usageContext);
        if (model) {
          providers.add(
            model.startsWith('@cf/') ? 'Cloudflare'
              : model.startsWith('gemini-') ? 'Gemini'
                : model.includes('/') ? 'OpenRouter' : 'AI',
          );
        }
        if (triples.length === 0) failedSamples += 1;
        parsedChunks.push(triples);
      } catch (error) {
        // Do not disguise an exhausted shared AI budget as empty model output.
        if (error instanceof AIUnavailableError && error.status === 429) throw error;
        failedSamples += 1;
        parsedChunks.push([]);
      }
    }

    if (parsedChunks.every((c) => c.length === 0)) {
      return NextResponse.json(
        { ok: false, error: 'The AI response did not contain extractable entity relationships after one format-repair attempt. Try adding more context or a clearer description.' },
        { status: 422 },
      );
    }

    // Aggregate entities (case-insensitive identity, first-seen casing wins).
    const entityMap = new Map<string, EntityNode>();
    const edgeMap = new Map<string, EntityEdge>();

    const upsertEntity = (rawName: string, type: string) => {
      const key = rawName.toLowerCase();
      const existing = entityMap.get(key);
      if (existing) {
        existing.mentions += 1;
        return existing.name;
      }
      const name = cleanName(rawName);
      const node: EntityNode = { name, type: EXPECTED_TYPES.has(type) ? type : 'Other', mentions: 1 };
      entityMap.set(key, node);
      return name;
    };

    for (const triples of parsedChunks) {
      for (const t of triples) {
        if (!t.source || !t.target || !t.relation) continue;
        const src = upsertEntity(t.source, t.sourceType || 'Other');
        const tgt = upsertEntity(t.target, t.targetType || 'Other');
        const rel = t.relation.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 80);
        if (!rel || src.toLowerCase() === tgt.toLowerCase()) continue;
        const edgeKey = `${src.toLowerCase()}|${rel}|${tgt.toLowerCase()}`;
        const existing = edgeMap.get(edgeKey);
        if (existing) existing.count += 1;
        else edgeMap.set(edgeKey, { source: src, relation: rel, target: tgt, count: 1 });
      }
    }

    // If sample text came from a URL, the main subject (title) is unknown to
    // the model output; the top-mention entity is still surfaced separately.
    const entities = [...entityMap.values()].sort((a, b) => b.mentions - a.mentions).slice(0, 40);
    const edges = [...edgeMap.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 50);
    const totalRelations = edges.reduce((s, e) => s + e.count, 0);

    const samplesAnalyzed = chunks.length;
    const recommendations: string[] = [];
    if (failedSamples > 0) {
      recommendations.push(`One or more content sections produced no entities — the graph is based on the ${samplesAnalyzed - failedSamples} section(s) that succeeded.`);
    }
    if (entities.length >= 30) {
      recommendations.push('Rich entity set detected — paginate topic clusters around your top 5 entities to capture more ranking surface.');
    }
    const scattered = entities.filter((e) => e.mentions <= 2).length;
    if (scattered > entities.length / 2) {
      recommendations.push('Most entities appear only once — your content may lack a focused central subject. Tie each section back to one core entity.');
    }
    if (recommendations.length === 0) {
      recommendations.push('Healthy entity density — search engines can reliably map this content to its topics. Cover unanswered subtopics to deepen the graph.');
    }

    return NextResponse.json({
      ok: true,
      result: {
        entities,
        edges,
        totalRelations,
        providersUsed: [...providers],
        samplesAnalyzed,
        source,
        recommendations,
      },
    });
  } catch (err) {
    return apiError('free-tools/ai-entity-graph', err);
  }
}