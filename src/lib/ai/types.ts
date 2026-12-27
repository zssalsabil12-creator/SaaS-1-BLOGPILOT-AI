/**
 * Provider-independent AI abstraction layer.
 *
 * The application code never talks to a specific vendor. Every AI operation
 * flows through a single `AIProvider` implementation chosen and sequenced by
 * the orchestrator (src/lib/ai/orchestrator.ts). Providers are interchangeable
 * through configuration (src/lib/ai/config.ts) — no host code changes when a
 * provider or model is swapped.
 *
 * Zero-cost-first design: the PRIMARY provider is Cloudflare Workers AI, reached
 * through a dedicated Cloudflare Worker that uses the `env.AI` binding (no
 * conventional third-party API key, no manual expiry/rotation in the app).
 * Secondary free-tier providers (Groq, OpenRouter) are automatic fallbacks and
 * degrade gracefully when unconfigured.
 */

export type ProviderId =
  | 'cloudflare'
  | 'groq'
  | 'openrouter'
  | 'gemini';

/** Coarse, non-secret health classification (safe to expose via /api/health/ai). */
export type ProviderStatus =
  | 'configured'
  | 'not_configured'
  | 'invalid'
  | 'temporarily_unavailable';

/** Request metadata used for cost attribution and public-tool quotas. Never contains prompt text or IPs. */
export interface AiUsageContext {
  operation: string;
  userId?: string | null;
  source?: 'app' | 'free-tool' | 'background' | 'system';
  /** Runtime-only rate-limit key. This value is never persisted. */
  freeAiRateLimitKey?: string;
}

export interface AiTokenUsage {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
}

/** A single normalized text-generation result produced by any provider. */
export interface GenerateResult {
  text: string;
  /** Empty when the response was cut off by the provider's output limit. */
  truncated: boolean;
  /** Human/provider-agnostic label surfaced in the usage ledger + logs. */
  provider: ProviderId;
  /** Concrete model id actually used (never hardcoded downstream). */
  model: string;
  /** Token usage reported by the provider when the API exposes it. */
  usage?: AiTokenUsage;
  /** Cloudflare AI Gateway log correlation id, when available. */
  gatewayLogId?: string;
}

/** Provider-agnostic request to generate text. */
export interface GenerateRequest {
  prompt: string;
  maxOutputTokens?: number;
  /** Optional temperature override (defaults to the provider's default). */
  temperature?: number;
  /** Optional concrete model override (the orchestrator drives the ladder). */
  model?: string;
  /** Per-attempt deadline supplied by the orchestrator; never forwarded to prompts. */
  timeoutMs?: number;
  /** Attribution metadata consumed by the orchestrator, not sent in prompts. */
  usageContext?: AiUsageContext;
}

/** A single text chunk yielded during streaming generation. */
export interface GenerateStreamChunk {
  text: string;
  done: boolean;
}

/**
 * The strongly typed contract every provider adapter implements. This is the
 * single seam the orchestrator depends on — provider-specific details never
 * escape an adapter.
 */
export interface AIProvider {
  readonly id: ProviderId;
  /** Free-tier models available right now; used for config-driven selection. */
  readonly models: string[];
  generateText(request: GenerateRequest): Promise<GenerateResult>;
  /**
   * Streaming text generation. Returns an async iterable of chunks.
   * Providers that do not support streaming should throw AIUnavailableError
   * with kind 'transient' — the orchestrator will fall back to non-streaming.
   */
  generateStream?(request: GenerateRequest): AsyncIterable<GenerateStreamChunk>;
  /** Lightweight reachability/auth probe. Must not throw. */
  healthCheck(): Promise<ProviderStatus>;
  /** Whether this provider is currently configured (env present). */
  isConfigured(): boolean;
}

/** Configuration describing how a provider is wired up (env-driven). */
export interface ProviderConfig {
  id: ProviderId;
  enabled: boolean;
  /** Ordered model ladder; first healthy/answer-able model in the list wins. */
  models: string[];
}
