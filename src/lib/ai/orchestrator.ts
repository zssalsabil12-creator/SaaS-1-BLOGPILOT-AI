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
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { recordAiProviderCall } from '@/lib/ai/provider-call-ledger';
import { reserveAiSpend, settleAiSpend } from '@/lib/ai/spend-budget';
import { estimateAiCost } from '@/lib/ai/pricing';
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
// Netlify synchronous functions have a 60-second ceiling. Public free tools
// must return before that platform limit rather than spend the full 150s
// application budget across slow free-tier providers.
const FREE_TOOL_DEADLINE_MS = Number(process.env.AI_FREE_TOOL_DEADLINE_MS) || 40_000;
const FREE_TOOL_PROVIDER_BUDGET_MS = Number(process.env.AI_FREE_TOOL_PROVIDER_BUDGET_MS) || 17_000;
// Keep bounded retries for the configured primary provider, but do not replay
// OpenRouter free-model requests: those retries consume the same daily quota.
const PRIMARY_RETRIES = 2;
const PRIMARY_RETRY_DELAY_MS = 700;

// The free public tools may use low-cost Cloudflare models, explicit
// OpenRouter free models, and Gemini Flash-Lite only. They never spill into
// paid Groq, standard Gemini Flash, or the materially pricier Cloudflare 70B.
const FREE_TOOL_MODELS: Partial<Record<ProviderId, ReadonlySet<string>>> = {
  cloudflare: new Set(['@cf/zai-org/glm-4.7-flash']),
  // Use the live free router once per request. Repeated free-model attempts
  // consume the same shared 50-request/day allowance and can exhaust it quickly.
  openrouter: new Set(['openrouter/free']),
  // Gemini 3.5 Flash-Lite is the preferred free-tier fallback for text and JSON extraction.
  gemini: new Set(['gemini-3.5-flash-lite']),
};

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
  // Public free tools have a separate low-cost provider/model allowlist.
  // Their daily quota is charged below for each actual provider attempt.
  const freeLimitKey = request.usageContext?.freeAiRateLimitKey;
  const isFreeTool = request.usageContext?.source === 'free-tool';

  const providers = buildProviders();
  const configs = getProviderConfigs();
  const orderedConfigs = isFreeTool
    ? [...configs].sort((a, b) => {
        const priority: Record<ProviderId, number> = {
          cloudflare: 0,
          gemini: 1,
          groq: 2,
          openrouter: 3,
        };
        return priority[a.id] - priority[b.id];
      })
    : configs;
  const deadline = Date.now() + (isFreeTool ? FREE_TOOL_DEADLINE_MS : TOTAL_DEADLINE_MS);

  let lastError: AIUnavailableError | null = null;
  let fallbackDepth = 0;
  let primarySkipped = 0;

  for (const cfg of orderedConfigs) {
    if (!cfg.enabled) continue;
    const provider = providers.get(cfg.id);
    if (!provider) continue;
    if (Date.now() > deadline) break;

    // Never route an advertised free tool to the billable Groq fallback.
    if (isFreeTool && cfg.id === 'groq') {
      fallbackDepth++;
      continue;
    }

    // Health gate: skip providers in an active cooldown window.
    if (isDown(cfg.id)) {
      console.warn(`[ai-orchestrator] skipping ${cfg.id} (in cooldown)`);
      primarySkipped++;
      continue;
    }

    // Choose the model ladder for this provider (config-driven, not hardcoded).
    const configuredModels = cfg.models.length ? cfg.models : provider.models;
    const freeAllowlist = FREE_TOOL_MODELS[cfg.id];
    const models = isFreeTool
      ? configuredModels.filter((model) => freeAllowlist?.has(model)).slice(0, 1)
      : configuredModels;
    if (models.length === 0) {
      fallbackDepth++;
      continue;
    }

    const perProviderDeadline = Date.now() + (
      isFreeTool
        ? FREE_TOOL_PROVIDER_BUDGET_MS
        : (Number(process.env.AI_PROVIDER_BUDGET_MS) || 45_000)
    );
    let providerSucceeded = false;

    for (const model of models) {
      // Block billable model overrides when no reliable unit price is configured.
      // This check happens before provider network I/O.
      const priceCheck = estimateAiCost({
        provider: cfg.id,
        model,
        requestedModel: model,
        inputChars: request.prompt.length,
        outputChars: 0,
      });
      if (priceCheck.costMethod === 'unpriced_model') {
        console.warn('[ai-orchestrator] skipping unpriced model: ' + cfg.id + '/' + model);
        fallbackDepth++;
        continue;
      }

      if (Date.now() > perProviderDeadline || Date.now() > deadline) {
        console.warn(`[ai-orchestrator] ${cfg.id} provider budget exceeded; pivoting.`);
        break;
      }

      // Retry this model attempt a bounded number of times on transient failures
      // (primary provider only to keep latency reasonable) before moving on.
      const maxRetries = cfg.id !== 'openrouter' && !isFreeTool && fallbackDepth === 0 && primarySkipped === 0
        ? PRIMARY_RETRIES
        : 0;
      let skipProvider = false;

      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        // Count each billable-capable provider attempt (including retries and
        // failovers), not just one browser action. This closes fallback abuse.
        if (freeLimitKey) {
          const limit = await checkRateLimit(freeLimitKey, RATE_LIMITS.freeAiDaily);
          if (!limit.allowed) {
            throw new AIUnavailableError('quota', 'Daily free AI limit reached. Try again tomorrow.', 429);
          }
        }

        // Reserve a conservative maximum before every provider attempt. Retries
        // and fallbacks each receive their own reservation and are settled once.
        const spendReservation = await reserveAiSpend({
          context: request.usageContext,
          provider: cfg.id,
          model,
          promptChars: request.prompt.length,
          maxOutputTokens: request.maxOutputTokens,
        });
        const remainingAttemptMs = Math.floor(Math.min(perProviderDeadline, deadline) - Date.now());
        if (remainingAttemptMs <= 0) {
          await settleAiSpend(spendReservation, { errorKind: 'transient' });
          break;
        }
        const requestTimeoutMs = Math.max(
          1,
          Math.min(
            Number(process.env.AI_PROVIDER_REQUEST_TIMEOUT_MS) || 15_000,
            remainingAttemptMs,
          ),
        );
        const callStartedAt = Date.now();
        try {
          const result = await provider.generateText({ ...request, model, timeoutMs: requestTimeoutMs });
          const normalizedResult = {
            ...result,
            // Router-based providers can select a concrete model different
            // from the requested alias (for example, openrouter/free).
            // Preserve that actual model in usage records and diagnostics.
            model: result.model || model,
            provider: cfg.id,
          };
          await settleAiSpend(spendReservation, { result: normalizedResult });
          await recordAiProviderCall({
            context: request.usageContext,
            result: normalizedResult,
            provider: cfg.id,
            model,
            promptChars: request.prompt.length,
            durationMs: Date.now() - callStartedAt,
            success: true,
          });
          recordOutcome(cfg.id, true);
          providerSucceeded = true;
          return { ...normalizedResult, fallbackDepth };
        } catch (error: unknown) {
          const aiError = normalizeError(error);
          await settleAiSpend(spendReservation, { errorKind: aiError.kind });
          await recordAiProviderCall({
            context: request.usageContext,
            provider: cfg.id,
            model,
            promptChars: request.prompt.length,
            durationMs: Date.now() - callStartedAt,
            success: false,
            // Keep diagnostics actionable without persisting provider messages or secrets.
            errorCode: `${aiError.kind}${aiError.status ? `_http_${aiError.status}` : ''}`,
          });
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
          const retryDelayMs = PRIMARY_RETRY_DELAY_MS * (attempt + 1);
          const remainingBudgetMs = Math.min(perProviderDeadline, deadline) - Date.now();
          if (attempt < maxRetries && remainingBudgetMs > retryDelayMs + 250) {
            console.warn(
              `[ai-orchestrator] ${cfg.id}/${model} transient failure (attempt ${attempt + 1}/${maxRetries + 1}); retrying.`,
            );
            await new Promise((r) => setTimeout(r, retryDelayMs));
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
  const freeLimitKey = request.usageContext?.freeAiRateLimitKey;
  const isFreeTool = request.usageContext?.source === 'free-tool';

  for (const cfg of configs) {
    if (!cfg.enabled) continue;
    const provider = providers.get(cfg.id);
    if (!provider || Date.now() > deadline) continue;
    if (isFreeTool && cfg.id === 'groq') continue;
    if (isDown(cfg.id) || !provider.generateStream) continue;

    const configuredModels = cfg.models.length ? cfg.models : provider.models;
    const freeAllowlist = FREE_TOOL_MODELS[cfg.id];
    const models = isFreeTool
      ? configuredModels.filter((model) => freeAllowlist?.has(model))
      : configuredModels;
    const perProviderDeadline = Date.now() + (Number(process.env.AI_PROVIDER_BUDGET_MS) || 45_000);

    for (const model of models) {
      if (Date.now() > perProviderDeadline || Date.now() > deadline) break;
      if (freeLimitKey) {
        const limit = await checkRateLimit(freeLimitKey, RATE_LIMITS.freeAiDaily);
        if (!limit.allowed) {
          throw new AIUnavailableError('quota', 'Daily free AI limit reached. Try again tomorrow.', 429);
        }
      }

      const spendReservation = await reserveAiSpend({
        context: request.usageContext,
        provider: cfg.id,
        model,
        promptChars: request.prompt.length,
        maxOutputTokens: request.maxOutputTokens,
      });
      const remainingAttemptMs = Math.floor(Math.min(perProviderDeadline, deadline) - Date.now());
      if (remainingAttemptMs <= 0) {
        await settleAiSpend(spendReservation, { errorKind: 'transient' });
        break;
      }
      const requestTimeoutMs = Math.max(
        1,
        Math.min(
          Number(process.env.AI_PROVIDER_REQUEST_TIMEOUT_MS) || 15_000,
          remainingAttemptMs,
        ),
      );
      const callStartedAt = Date.now();
      let output = '';
      try {
        const stream = provider.generateStream({ ...request, model, timeoutMs: requestTimeoutMs });
        for await (const chunk of stream) {
          output += chunk.text;
          yield chunk;
        }
        const normalizedResult: GenerateResult = { text: output, truncated: false, provider: cfg.id, model };
        await settleAiSpend(spendReservation, { result: normalizedResult });
        await recordAiProviderCall({
          context: request.usageContext, result: normalizedResult, provider: cfg.id, model,
          promptChars: request.prompt.length, durationMs: Date.now() - callStartedAt, success: true,
        });
        recordOutcome(cfg.id, true);
        return;
      } catch (error: unknown) {
        const aiError = normalizeError(error);
        await settleAiSpend(spendReservation, { errorKind: aiError.kind });
        await recordAiProviderCall({
          context: request.usageContext, provider: cfg.id, model,
          promptChars: request.prompt.length, durationMs: Date.now() - callStartedAt,
          success: false, errorCode: aiError.name || aiError.kind,
        });
        if (isClientError(aiError.kind)) throw aiError;
        if (!isTransient(aiError.kind)) throw aiError;
        console.warn('[ai-orchestrator] streaming failed; trying the next configured model.');
      }
    }
    recordOutcome(cfg.id, false);
  }
  throw new AIUnavailableError('transient', 'Streaming not available from any configured provider.');
}
export function isAiConfigured(): boolean {
  return getProviderConfigs().some((c) => c.enabled);
}

function normalizeError(error: unknown): AIUnavailableError {
  if (error instanceof AIUnavailableError) return error;
  const msg = (error as Error)?.message || 'unknown AI error';
  return new AIUnavailableError('transient', msg);
}
