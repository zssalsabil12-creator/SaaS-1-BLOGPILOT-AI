/**
 * Cloudflare Workers AI — dedicated gateway Worker.
 *
 * This Worker is the application-to-Cloudflare bridge for the PRIMARY AI
 * provider. It exposes MINIMAL, authenticated endpoints that:
 *
 *   - authenticate requests from the Next.js app using a shared secret token
 *   - validate request payloads (Zod-equivalent structural checks, no deps)
 *   - enforce request limits (max prompt size, bounded output, timeouts)
 *   - invoke the `env.AI` binding (no third-party API key, no rotation)
 *   - return normalized responses (non-streaming) or SSE streams (streaming)
 *   - return structured errors
 *   - handle timeouts gracefully
 *
 * It is NOT an unrestricted public proxy to Workers AI. Every model call is an
 * explicit, validated, authenticated request with a fixed model ladder.
 *
 * Endpoints:
 *   GET  /health     — binding reachability check (no model invocation)
 *   POST /generate   — non-streaming text generation (returns JSON)
 *   POST /stream     — streaming text generation (returns SSE)
 *
 * Deploy:  npx wrangler deploy   (from this directory)
 * Secrets: npx wrangler secret put AI_WORKER_TOKEN   (match AI_CLOUDFLARE_WORKER_TOKEN)
 */

export interface Env {
  AI: Ai;
  AI_WORKER_TOKEN: string;
}

interface GenerateBody {
  model?: string;
  prompt?: string;
  maxOutputTokens?: number;
  temperature?: number;
}

const MAX_PROMPT_CHARS = 160_000;
const MAX_OUTPUT_TOKENS = 16_384;
const DEFAULT_OUTPUT_TOKENS = 1024;
// Model ladder allowed through this gateway (config parity with src/lib/ai/config.ts).
const ALLOWED_MODELS = new Set<string>([
  '@cf/zai-org/glm-4.7-flash',
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  '@cf/meta/llama-3.2-3b-instruct',
]);

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function authError(): Response {
  return json({ ok: false, code: 'unauthorized', error: 'Unauthorized' }, 401);
}

const worker = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Bearer-token auth for every route. Use timing-safe comparison.
    const authHeader = request.headers.get('Authorization') || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    const expected = env.AI_WORKER_TOKEN || '';
    if (!expected || token.length === 0 || !timingSafeEqual(token, expected)) {
      return authError();
    }

    if (request.method === 'GET' && url.pathname === '/health') {
      // Light reachability check only — no model invocation.
      if (!env.AI) return json({ ok: false, code: 'binding_missing', error: 'AI binding missing' }, 503);
      return json({ ok: true });
    }

    if (request.method === 'POST' && url.pathname === '/generate') {
      return handleGenerate(request, env);
    }

    if (request.method === 'POST' && url.pathname === '/stream') {
      return handleStream(request, env);
    }

    return json({ ok: false, code: 'not_found', error: 'Not found' }, 404);
  },
};

export default worker;

/** Shared validation for generate and stream endpoints. */
function validateBody(body: unknown): { ok: true; body: GenerateBody } | { ok: false; response: Response } {
  const b = body as GenerateBody;
  if (typeof b.prompt !== 'string' || b.prompt.length < 1) {
    return { ok: false, response: json({ ok: false, code: 'invalid_request', error: 'Missing prompt' }, 400) };
  }
  if (b.prompt.length > MAX_PROMPT_CHARS) {
    return { ok: false, response: json({ ok: false, code: 'invalid_request', error: 'Prompt too large' }, 413) };
  }
  if (!b.model || !ALLOWED_MODELS.has(b.model)) {
    return { ok: false, response: json({ ok: false, code: 'invalid_request', error: 'Model not allowed' }, 400) };
  }
  return { ok: true, body: b };
}

/**
 * Normalize provider usage to billable token totals. Reasoning tokens are
 * billed as output and tool-produced prompt tokens are billed as input.
 */
export function normalizeUsage(rawUsage: Record<string, unknown>) {
  const firstNumber = (...values: unknown[]): number | undefined =>
    values.find((value): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0);

  const promptTokens = firstNumber(rawUsage.prompt_tokens, rawUsage.input_tokens, rawUsage.promptTokenCount, rawUsage.prompt_token_count);
  const toolPromptTokens = firstNumber(rawUsage.toolUsePromptTokenCount, rawUsage.tool_use_prompt_token_count);
  const candidateTokens = firstNumber(rawUsage.completion_tokens, rawUsage.output_tokens, rawUsage.candidatesTokenCount, rawUsage.candidateTokenCount);
  const thoughtsTokens = firstNumber(rawUsage.thoughtsTokenCount, rawUsage.thoughts_token_count);
  const totalTokens = firstNumber(rawUsage.total_tokens, rawUsage.totalTokenCount, rawUsage.total_token_count);

  const inputParts = [promptTokens, toolPromptTokens].filter((value): value is number => value !== undefined);
  const outputParts = [candidateTokens, thoughtsTokens].filter((value): value is number => value !== undefined);
  const inputTokens = inputParts.reduce((sum, value) => sum + value, 0);
  const outputTokens = outputParts.reduce((sum, value) => sum + value, 0);

  if (inputParts.length === 0 && outputParts.length === 0 && totalTokens === undefined) return undefined;
  return {
    ...(inputParts.length ? { inputTokens } : {}),
    ...(outputParts.length ? { outputTokens } : {}),
    ...(totalTokens !== undefined ? { totalTokens } : {}),
  };
}

async function handleGenerate(request: Request, env: Env): Promise<Response> {
  if (!env.AI) {
    return json({ ok: false, code: 'binding_missing', error: 'AI binding missing' }, 503);
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return json({ ok: false, code: 'invalid_request', error: 'Invalid JSON body' }, 400);
  }

  const validation = validateBody(raw);
  if (!validation.ok) return validation.response;
  const body = validation.body;

  const maxOutputTokens = clamp(
    typeof body.maxOutputTokens === 'number' ? body.maxOutputTokens : DEFAULT_OUTPUT_TOKENS,
    1,
    MAX_OUTPUT_TOKENS,
  );
  const temperature = typeof body.temperature === 'number' ? clamp(body.temperature, 0, 2) : 0.2;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 55_000);

  try {
    // Keep customer prompts inside the provider call only. The application
    // stores model/token/cost metadata, never prompt or response payload logs.
    const rawResult = await env.AI.run(body.model, {
      messages: [{ role: 'user', content: body.prompt }],
      max_tokens: maxOutputTokens,
      temperature,
    });
    const result = rawResult as {
      response?: string;
      usage?: Record<string, unknown>;
      usageMetadata?: Record<string, unknown>;
    };

    const text = typeof result?.response === 'string' ? result.response.trim() : '';
    if (!text) {
      return json({ ok: false, code: 'empty_response', error: 'Empty model response' }, 502);
    }

    const rawUsage = result.usage ?? result.usageMetadata;
    const usage = rawUsage && typeof rawUsage === 'object'
      ? normalizeUsage(rawUsage)
      : undefined;

    return json({
      ok: true,
      model: body.model,
      text,
      ...(usage ? { usage } : {}),
    });
  } catch (err: unknown) {
    if (controller.signal.aborted) {
      return json({ ok: false, code: 'timeout', error: 'Model request timed out' }, 504);
    }
    const msg = err instanceof Error ? err.message : 'unknown';
    if (/429|rate.?limit|quota|neurons/i.test(msg)) {
      return json({ ok: false, code: 'rate_limited', error: 'Rate limited' }, 429);
    }
    console.error('env.AI.run failed:', msg);
    return json({ ok: false, code: 'provider_error', error: 'Provider error' }, 502);
  } finally {
    clearTimeout(timer);
  }
}

async function handleStream(request: Request, env: Env): Promise<Response> {
  if (!env.AI) {
    return json({ ok: false, code: 'binding_missing', error: 'AI binding missing' }, 503);
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return json({ ok: false, code: 'invalid_request', error: 'Invalid JSON body' }, 400);
  }

  const validation = validateBody(raw);
  if (!validation.ok) return validation.response;
  const body = validation.body;

  const maxOutputTokens = clamp(
    typeof body.maxOutputTokens === 'number' ? body.maxOutputTokens : DEFAULT_OUTPUT_TOKENS,
    1,
    MAX_OUTPUT_TOKENS,
  );
  const temperature = typeof body.temperature === 'number' ? clamp(body.temperature, 0, 2) : 0.2;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 55_000);

  try {
    const stream = (await env.AI.run(body.model, {
      messages: [{ role: 'user', content: body.prompt }],
      max_tokens: maxOutputTokens,
      temperature,
      stream: true,
    })) as ReadableStream;

    // Transform the raw AI stream into application-level SSE events.
    // Format: "data: {json}\n\n" with "data: [DONE]\n\n" at end.
    const model = body.model;
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    let buffer = '';
    let finished = false;

    const transform = new TransformStream({
      transform(chunk: Uint8Array, controller) {
        buffer += decoder.decode(chunk, { stream: true });

        // Process complete SSE lines from the AI binding.
        const lines = buffer.split('\n');
        // Keep incomplete last line in buffer.
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed === 'data: [DONE]') {
            if (trimmed === 'data: [DONE]' && !finished) {
              finished = true;
              controller.enqueue(encoder.encode('data: [DONE]\n\n'));
            }
            continue;
          }

          // Strip "data: " prefix if present.
          const jsonStr = trimmed.startsWith('data: ') ? trimmed.slice(6) : trimmed;
          try {
            const parsed = JSON.parse(jsonStr) as { response?: string };
            const text = parsed?.response || '';
            if (text) {
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ text, done: false })}\n\n`),
              );
            }
          } catch {
            // Non-JSON line — skip silently (some models emit metadata lines).
          }
        }
      },

      flush(controller) {
        // Send any remaining buffer.
        if (buffer.trim()) {
          const jsonStr = buffer.trim().startsWith('data: ')
            ? buffer.trim().slice(6)
            : buffer.trim();
          try {
            const parsed = JSON.parse(jsonStr) as { response?: string };
            const text = parsed?.response || '';
            if (text) {
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ text, done: false })}\n\n`),
              );
            }
          } catch {
            // ignore
          }
        }
        if (!finished) {
          controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        }
        clearTimeout(timer);
      },
    });

    return new Response(stream.pipeThrough(transform), {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  } catch (err: unknown) {
    clearTimeout(timer);
    if (controller.signal.aborted) {
      return json({ ok: false, code: 'timeout', error: 'Model request timed out' }, 504);
    }
    const msg = err instanceof Error ? err.message : 'unknown';
    if (/429|rate.?limit|quota|neurons/i.test(msg)) {
      return json({ ok: false, code: 'rate_limited', error: 'Rate limited' }, 429);
    }
    console.error('env.AI.run (stream) failed:', msg);
    return json({ ok: false, code: 'provider_error', error: 'Provider error' }, 502);
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Constant-time string comparison to avoid leaking token through timing. */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}
