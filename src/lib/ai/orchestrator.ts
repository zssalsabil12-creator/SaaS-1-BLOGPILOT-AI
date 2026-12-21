/**
 * AI orchestrator — the single provider-independent entry point.
 *
 * Tries the configured providers in order (see src/lib/ai/config.ts). Defaults:
 * Cloudflare (primary) → Groq → OpenRouter → Gemini (legacy). Behavior:
 *
 *  - Health-gated: providers in a cooldown window are skipped.
 *  - Fallback only for transient/quota failures (timeout, 429, 5xx, network).
 *    User/bad-request errors are surfaced immediately — we never burn a
 *    fallback (or the user's time) on a bad request.
 *  - Bounded latency: overall deadline + per-provider time budget so a
 *    struggling provider never starves the healthy ones.
 *  - Retry: the primary path is retried a bounded number of times with backoff
 *    on transient failures before pivoting to the next provider.
 *  - Streaming: optional streaming generation for providers that support it
 *    (currently Cloudflare). Falls back to non-streaming on failure.
 *
 * IMPORTANT (credit accounting): one call to generate() performs ONE logical
 * AI operation. Fallback happens entirely inside this function, so the caller
 * (which reserves a single credit) is billed exactly once. If every provider
 * fails, this throws AIUnavailableError and the caller runs its existing
 * refund-on-failure flow.
 */

import { AIUnavailableError, isClientError, isTransient } from '@/lib/ai/errors';
import { getProviderConfigs } from '@/lib/ai/config';
import { isDown, recordOutcome } from '@/lib/ai/health';
import type {
  GenerateRequest,
  GenerateResult,
  GenerateStreamChunk,
  ProviderId,
} from '@/lib/ai/types';
import { CloudflareProvider } from '@/lib/ai/providers/cloudflare';
import { GroqProvider } from '@/lib/ai/providers/groq';
import { OpenRouterProvider } from '@/lib/ai/providers/openrouter';
import { GeminiProvider } from '@/lib/ai/providers/gemini';
import type { AIProvider } from '@/lib/ai/types';

const TOTAL_DEADLINE_MS = Number(process.env.AI_TOTAL_DEADLINE_MS) || 150_000;
const PRIMARY_RETRIES = 2;
const PRIMARY_RETRY_DELAY_MS = 700;

function buildProviders(): Map<ProviderId, AIProvider> {
  const providers = new Map<ProviderId, AIProvider>();
  for (const p of [new CloudflareProvider(), new GroqProvider(), new OpenRouterProvider(), new GeminiProvider()]) {
    providers.set(p.id, p);
  }
  return providers;
}

export interface GenerateOutcome extends GenerateResult {
  /** How many providers were tried before a success (0 = first provider). */
  fallbackDepth: number;
}

/**
 * Runs the provider ladder for a single text generation request.
 * Never falls back for bad requests; returns normalized output; throws
 * AIUnavailableError when every configured provider failed.
 */
export async function generate(
  request: GenerateRequest,
): Promise<GenerateOutcome> {
  const providers = buildProviders();
  const configs = getProviderConfigs();
  const deadline = Date.now() + TOTAL_DEADLINE_MS;

  let lastError: AIUnavailableError | null = null;
  let fallbackDepth = 0;
  let primarySkipped = 0;

  for (const cfg of configs) {
    if (!cfg.enabled) continue;
    const provider = providers.get(cfg.id);
    if (!provider) continue;
    if (Date.now() > deadline) break;

    // Health gate: skip providers in an active cooldown window.
    if (isDown(cfg.id)) {
      console.warn(`[ai-orchestrator] skipping ${cfg.id} (in cooldown)`);
      primarySkipped++;
      continue;
    }

    // Choose the model ladder for this provider (config-driven, not hardcoded).
    const models = cfg.models.length ? cfg.models : provider.models;

    const perProviderDeadline = Date.now() + (Number(process.env.AI_PROVIDER_BUDGET_MS) || 45_000);
    let providerSucceeded = false;

    for (const model of models) {
      if (Date.now() > perProviderDeadline || Date.now() > deadline) {
        console.warn(`[ai-orchestrator] ${cfg.id} provider budget exceeded; pivoting.`);
        break;
      }

      // Retry this model attempt a bounded number of times on transient failures
      // (primary provider only to keep latency reasonable) before moving on.
      const maxRetries = fallbackDepth === 0 && primarySkipped === 0 ? PRIMARY_RETRIES : 0;
      let skipProvider = false;

      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          const result = await provider.generateText({ ...request, model });
          recordOutcome(cfg.id, true);
          providerSucceeded = true;
          return {
            ...result,
            // Router-based providers can select a concrete model different
            // from the requested alias (for example, openrouter/free).
            // Preserve that actual model in usage records and diagnostics.
            model: result.model || model,
            provider: cfg.id,
            fallbackDepth,
          };
        } catch (error: unknown) {
          const aiError = normalizeError(error);
          lastError = aiError;

          // Invalid credentials or a stale forced-enabled provider must not
          // block healthy fallback providers. Skip this provider for the
          // current request and continue down the configured provider ladder.
          if (aiError.kind === 'invalid' || aiError.kind === 'not_configured') {
            recordOutcome(cfg.id, false);
            skipProvider = true;
            break;
          }

          // A malformed/user request should not be retried against other providers.
          if (aiError.kind === 'bad_request') {
            recordOutcome(cfg.id, false);
            throw aiError;
          }
          if (!isTransient(aiError.kind)) {
            throw aiError;
          }

          // Transient/quota: retry (with backoff) then break out to the next
          // model/provider.
          if (attempt < maxRetries) {
            console.warn(
              `[ai-orchestrator] ${cfg.id}/${model} transient failure (attempt ${attempt + 1}/${maxRetries + 1}); retrying.`,
            );
            await new Promise((r) => setTimeout(r, PRIMARY_RETRY_DELAY_MS * (attempt + 1)));
            continue;
          }
          break;
        }
      }
      if (skipProvider) break;
    }

    // Only mark the provider down when its ENTIRE model ladder failed — a lone
    // model hiccup should try the next model instead of cooling the provider.
    if (!providerSucceeded && lastError) {
      recordOutcome(cfg.id, false);
    }

    fallbackDepth++;
  }

  if (lastError) {
    throw new AIUnavailableError(
      lastError.kind === 'quota' ? 'quota' : 'transient',
      'All AI providers failed after automatic failover.',
      lastError.status,
    );
  }

  // No provider was configured/enabled at all.
  const anyConfigured = configs.some((c) => c.enabled);
  throw new AIUnavailableError(
    anyConfigured ? 'transient' : 'not_configured',
    anyConfigured
      ? 'AI generation failed after trying all configured providers.'
      : 'AI generation is not configured. No provider is enabled.',
  );
}

/**
 * Streaming generation — returns an async iterable of text chunks.
 * Tries providers in order; the first provider with generateStream support
 * wins. Falls back to non-streaming if all streaming attempts fail.
 */
export async function* generateStream(
  request: GenerateRequest,
): AsyncIterable<GenerateStreamChunk> {
  const providers = buildProviders();
  const configs = getProviderConfigs();
  const deadline = Date.now() + TOTAL_DEADLINE_MS;

  let fallbackDepth = 0;
  let primarySkipped = 0;

  for (const cfg of configs) {
    if (!cfg.enabled) continue;
    const provider = providers.get(cfg.id);
    if (!provider) continue;
    if (Date.now() > deadline) break;

    if (isDown(cfg.id)) {
      console.warn(`[ai-orchestrator] skipping ${cfg.id} (in cooldown)`);
      primarySkipped++;
      continue;
    }

    if (!provider.generateStream) {
      // Provider does not support streaming — skip to next.
      fallbackDepth++;
      continue;
    }

    const models = cfg.models.length ? cfg.models : provider.models;
    const perProviderDeadline = Date.now() + (Number(process.env.AI_PROVIDER_BUDGET_MS) || 45_000);

    for (const model of models) {
      if (Date.now() > perProviderDeadline || Date.now() > deadline) break;

      try {
        const stream = provider.generateStream({ ...request, model });
        // Yield from the provider stream. If it throws, we catch below.
        for await (const chunk of stream) {
          yield chunk;
        }
        // Stream completed successfully.
        recordOutcome(cfg.id, true);
        return;
      } catch (error: unknown) {
        const aiError = normalizeError(error);
        if (isClientError(aiError.kind)) {
          recordOutcome(cfg.id, false);
          throw aiError;
        }
        if (!isTransient(aiError.kind)) {
          throw aiError;
        }
        // Transient — try next model/provider.
        console.warn(
          `[ai-orchestrator] ${cfg.id}/${model} streaming failed; trying next.`,
        );
      }
    }

    recordOutcome(cfg.id, false);
    fallbackDepth++;
  }

  // No streaming provider succeeded — throw so caller can fall back to non-streaming.
  throw new AIUnavailableError(
    'transient',
    'Streaming not available from any configured provider.',
  );
}

export function isAiConfigured(): boolean {
  return getProviderConfigs().some((c) => c.enabled);
}

function normalizeError(error: unknown): AIUnavailableError {
  if (error instanceof AIUnavailableError) return error;
  const msg = (error as Error)?.message || 'unknown AI error';
  return new AIUnavailableError('transient', msg);
}
