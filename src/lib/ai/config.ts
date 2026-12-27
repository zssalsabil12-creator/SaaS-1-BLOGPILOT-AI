/**
 * Provider registry and model selection — the ONLY place provider identity and
 * model names are configured. Application code never hardcodes a model string
 * or a provider name; it delegates to the orchestrator which reads this config.
 *
 * Switching provider/models is a pure config change (env vars), not a code
 * change. Defaults use a cost-first primary ladder; some resilience
 * fallbacks may be billable and are excluded from public free-tool routing:
 *
 *   Primary   : Cloudflare Workers AI (via the dedicated Worker + env.AI
 *               binding — no conventional API key, no expiry/rotation).
 *   Fallback 1: Groq API (GROQ_API_KEY; usage may be billable).
 *   Fallback 2: OpenRouter free tier (OPENROUTER_API_KEY, `:free` models).
 *   Legacy    : Google Gemini (GEMINI_API_KEY) — retained for compatibility.
 *
 * NOTE (cost safety): the Gemini ladder contains only Flash / Flash-Lite
 * models with a listed free tier, subject to each Google project’s eligibility
 * and model quotas. Paid-tier prices are still included in our cost ledger;
 * never assume a provider request is free just because the model has a free tier.
 *
 * The order can be overridden with AI_PROVIDER_ORDER (comma-separated ids).
 * Each provider's model ladder can be overridden with
 * AI_<PROVIDER>_MODELS (comma-separated ids), e.g. AI_GROQ_MODELS.
 *
 * MODEL HYGIENE (Phase 2): this file is the ONLY place default model ids
 * live. When a provider retires a model id: replace it in MODEL_LADDERS
 * below (quality-first ordering within each ladder), keep the env override
 * working, and let the health layer (`ai/health.ts`) cool the failure down —
 * never hot-patch model strings at call sites. Free-tier safety: no paid-only
 * model id may enter a default ladder (see the Gemini note above).
 */

import type { ProviderConfig, ProviderId } from '@/lib/ai/types';

const DEFAULT_ORDER: ProviderId[] = ['cloudflare', 'groq', 'openrouter', 'gemini'];

const MODEL_LADDERS: Record<ProviderId, string[]> = {
  // Cloudflare Workers AI — cost-first ladder: the lightweight model runs
  // before the materially more expensive 70B fallback.
  cloudflare: [
    '@cf/zai-org/glm-4.7-flash',
    '@cf/meta/llama-3.2-3b-instruct',
    '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  ],
  // Groq OpenAI-compatible API. The retired Llama 3.3 70B model is replaced
  // by the currently supported GPT-OSS 120B model.
  groq: ['openai/gpt-oss-120b'],
  // Prefer the live OpenRouter free-model router: it selects among
  // currently available free models instead of repeatedly targeting one
  // upstream that may be throttled or slow. Keep explicit free variants as
  // fallbacks; never add a paid model to this default ladder.
  openrouter: [
    'openrouter/free',
    'recursive/flint-v1.1:free',
    'nvidia/nemotron-3.5-lightning:free',
    'google/gemma-4-31b-it:free',
  ],
  // Gemini Flash / Flash-Lite models with a published free tier. Pin model
  // IDs (no rolling alias): Lite is the cheapest paid-tier fallback, followed
  // by stable Flash models. Free-tier eligibility remains project-specific.
  gemini: ['gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash'],
};

function csv(value: string | undefined, fallback: string[]): string[] {
  if (!value) return fallback;
  const items = value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return items.length ? items : fallback;
}

function envModels(provider: ProviderId): string[] {
  switch (provider) {
    case 'cloudflare':
      return csv(process.env.AI_CLOUDFLARE_MODELS, MODEL_LADDERS.cloudflare);
    case 'groq':
      return csv(process.env.AI_GROQ_MODELS, MODEL_LADDERS.groq);
    case 'openrouter':
      return csv(process.env.AI_OPENROUTER_MODELS, MODEL_LADDERS.openrouter);
    case 'gemini':
      return csv(process.env.AI_GEMINI_MODELS, MODEL_LADDERS.gemini);
  }
}

function isConfigured(provider: ProviderId): boolean {
  switch (provider) {
    case 'cloudflare':
      // Cloudflare path is configured whenever a Worker endpoint + secret token
      // are present. The binding itself lives in the Worker, never here.
      return !!(
        process.env.AI_CLOUDFLARE_WORKER_URL?.trim() &&
        process.env.AI_CLOUDFLARE_WORKER_TOKEN?.trim()
      );
    case 'groq':
      return !!process.env.GROQ_API_KEY?.trim();
    case 'openrouter':
      return !!process.env.OPENROUTER_API_KEY?.trim();
    case 'gemini':
      return !!(
        process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_GENERATIVE_API_KEY?.trim()
      );
  }
}

function enabled(provider: ProviderId, configured: boolean): boolean {
  // An override may disable a configured provider, but must never enable a
  // provider whose server-side credential or endpoint is missing.
  if (!configured) return false;

  const override = process.env[`AI_${provider.toUpperCase()}_ENABLED`];
  if (override != null && override.trim() !== '') {
    return ['1', 'true', 'yes', 'on'].includes(override.trim().toLowerCase());
  }
  return true;
}

/** Returns the effective ordered provider configuration. */
export function getProviderConfigs(): ProviderConfig[] {
  const order = csv(process.env.AI_PROVIDER_ORDER, DEFAULT_ORDER).filter(
    (id): id is ProviderId => (DEFAULT_ORDER as string[]).includes(id),
  );
  // Ensure any provider not explicitly ordered still appears (dedupe, keep tail).
  for (const id of DEFAULT_ORDER) {
    if (!order.includes(id)) order.push(id);
  }

  return order.map((id) => {
    const configured = isConfigured(id);
    return {
      id,
      enabled: enabled(id, configured),
      models: envModels(id),
    };
  });
}

/** Convenience: the primary (first enabled) provider's id for health UI. */
export function primaryProviderId(): ProviderId | null {
  const cfg = getProviderConfigs().find((c) => c.enabled);
  return cfg ? cfg.id : null;
}

export function isAnyProviderConfigured(): boolean {
  return getProviderConfigs().some((c) => c.enabled);
}
