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
import { parseTriples, type RawTriple } from '@/lib/free-tools/entity-graph';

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

async function extractChunk(chunk: string, usageContext: AiUsageContext): Promise<{ triples: RawTriple[]; model: string }> {
  const prompt =
    `Extract explicit subject–relationship–object facts from the supplied text. ` +
    `Return ONLY valid JSON matching this exact schema: ` +
    `{"triples":[{"source":"OpenAI","sourceType":"Organization","relation":"develops","target":"GPT","targetType":"Product"}]}. ` +
    `For example, the sentence "OpenAI develops GPT" must become one triple with source OpenAI, relation develops, and target GPT. ` +
    `Use the real names from the text, keep each relation as a short lowercase verb phrase, and return up to 20 triples. ` +
    `Allowed entity types: Person, Organization, Topic, Place, Product, Other. ` +
    `Do not describe the text, explain your answer, or add facts not stated. Do not wrap JSON in Markdown. ` +
    `If the text contains no direct subject–relationship–object fact, return exactly {"triples":[]}.\n\nTEXT:\n${chunk}`;
  const out = await generateTextChecked(prompt, 900, usageContext);
  const triples = parseTriples(out.text);
  if (triples.length === 0) {
    const response = out.text.trim();
    // Log only shape metadata. Never log the user text or the model's content.
    console.warn('[entity-graph] AI response was not structured as relationships', {
      model: out.model,
      length: response.length,
      firstCharacterCode: response.length ? response.charCodeAt(0) : null,
      startsWithObject: response.startsWith('{'),
      startsWithArray: response.startsWith('['),
      hasMarkdownFence: response.includes('```'),
      containsTriplesKey: /\btriples\b/i.test(response),
    });
  }
  return { triples, model: out.model };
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
    // Limit public free requests to two sections and process them concurrently.
    // This keeps the endpoint inside the serverless execution window.
    const maxAnalyzedChars = CHUNK_SIZE * 2 - CHUNK_OVERLAP;
    const truncatedInput = text.length > maxAnalyzedChars;
    const chunks = chunkText(text.slice(0, maxAnalyzedChars)).slice(0, 2);
    const providers = new Set<string>();
    const extractionResults = await Promise.all(chunks.map(async (chunk) => {
      try {
        return await extractChunk(chunk, usageContext);
      } catch (error) {
        // Preserve explicit quota errors and retain other failures so an
        // upstream outage is never misreported as "no extractable entities".
        if (error instanceof AIUnavailableError && error.status === 429) throw error;
        return { triples: [] as RawTriple[], model: '', failure: error };
      }
    }));
    const parsedChunks = extractionResults.map((result) => result.triples);
    const failedSamples = extractionResults.filter((result) => result.triples.length === 0).length;
    for (const result of extractionResults) {
      if (!result.model) continue;
      providers.add(
        result.model.startsWith('@cf/') ? 'Cloudflare'
          : result.model.startsWith('gemini-') ? 'Gemini'
            : result.model.includes('/') ? 'OpenRouter' : 'AI',
      );
    }

    if (parsedChunks.every((c) => c.length === 0)) {
      const firstFailure = extractionResults.find((result) => 'failure' in result)?.failure;
      if (firstFailure) throw firstFailure;
      return NextResponse.json(
        { ok: false, error: 'The AI response did not contain structured entity relationships. Try text that clearly states facts such as "Company A develops Product B".' },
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
    if (truncatedInput) {
      recommendations.push('Only the first two content sections were analyzed to keep the free scan fast. Shorten the text to focus the graph on the most important material.');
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