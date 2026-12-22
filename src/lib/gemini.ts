/**
 * Backward-compatible AI facade.
 *
 * This module historically hosted the Gemini SDK integration and exposed a
 * small, stable API that the rest of the application consumes. Those callers
 * (article generation, SEO analysis, free tools, health) are intentionally left
 * unchanged — this facade now delegates to the provider-independent AI layer
 * (src/lib/ai/orchestrator.ts), so application code no longer knows or cares
 * which provider answers a request.
 *
 * Exported surface (kept identical for compatibility):
 *   generateText(prompt, maxOutputTokens?)            -> string
 *   generateTextChecked(prompt, maxOutputTokens?)     -> { text, truncated, model }
 *   generateTextWithFallback(prompt, maxOutputTokens?)-> { text, provider }
 *   generateTextStream(prompt, maxOutputTokens?)      -> AsyncIterable<GenerateStreamChunk>
 *   isAiConfigured()                                -> "is any provider ready" (canonical)
 *   isGeminiConfigured() / isOpenRouterConfigured()  -> deprecated aliases of isAiConfigured
 *   GeminiUnavailableError                            -> normalized AI error
 */

import { generate, generateStream, isAiConfigured as isAiConfiguredProvider } from '@/lib/ai/orchestrator';
import { AIUnavailableError } from '@/lib/ai/errors';
import type { AiUsageContext, GenerateStreamChunk } from '@/lib/ai/types';

// Re-export so existing importers (e.g. src/lib/utils.ts) keep `instanceof`
// working against errors thrown by the orchestrator.
export { AIUnavailableError as GeminiUnavailableError };

const DEFAULT_MAX_TOKENS = 1024;

/**
 * Canonical check: true when at least one AI provider is configured & enabled
 * (Cloudflare, Groq, OpenRouter, or legacy Gemini — see `ai/config.ts`).
 * New code should use this; the two legacy aliases below are kept so the
 * ~15 existing call sites behave identically without a risky rename sweep.
 */
export function isAiConfigured(): boolean {
  return isAiConfiguredProvider();
}

/**
 * @deprecated Use `isAiConfigured()` — historically "Gemini configured", now
 * provider-independent. Kept as a pure alias (identical behavior).
 */
export function isGeminiConfigured(): boolean {
  return isAiConfiguredProvider();
}

/**
 * @deprecated Use `isAiConfigured()` — there is no longer a distinct
 * "OpenRouter" flag. Kept as a pure alias (identical behavior).
 */
export function isOpenRouterConfigured(): boolean {
  return isAiConfiguredProvider();
}

export async function generateText(
  prompt: string,
  maxOutputTokens: number = DEFAULT_MAX_TOKENS,
  usageContext?: AiUsageContext,
): Promise<string> {
  const out = await generate({ prompt, maxOutputTokens, usageContext });
  return out.text;
}

export async function generateTextChecked(
  prompt: string,
  maxOutputTokens: number = DEFAULT_MAX_TOKENS,
  usageContext?: AiUsageContext,
): Promise<{ text: string; truncated: boolean; model: string }> {
  const out = await generate({ prompt, maxOutputTokens, usageContext });
  return { text: out.text, truncated: out.truncated, model: out.model };
}

export async function generateTextWithFallback(
  prompt: string,
  maxOutputTokens: number = DEFAULT_MAX_TOKENS,
  usageContext?: AiUsageContext,
): Promise<{ text: string; provider: string }> {
  const out = await generate({ prompt, maxOutputTokens, usageContext });
  return { text: out.text, provider: out.provider };
}

/**
 * Streaming text generation. Returns an async iterable of text chunks.
 * Use for long-form content (articles, rewrites) where progressive output
 * improves user experience. For structured JSON or short tasks, prefer
 * generateText() or generateTextChecked().
 */
export async function* generateTextStream(
  prompt: string,
  maxOutputTokens: number = DEFAULT_MAX_TOKENS,
): AsyncIterable<GenerateStreamChunk> {
  yield* generateStream({ prompt, maxOutputTokens });
}
