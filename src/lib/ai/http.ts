/**
 * Shared OpenAI-compatible Chat Completions client.
 *
 * Groq and OpenRouter both speak the OpenAI `/chat/completions` schema, so a
 * single thin client serves both adapters. It owns the timeout, error
 * classification, and normalization to the provider-agnostic GenerateResult.
 */

import { AIUnavailableError, classifyHttpError, classifyNetworkError } from '@/lib/ai/errors';
import type { AiTokenUsage, GenerateRequest } from '@/lib/ai/types';

const DEFAULT_TIMEOUT_MS = 60_000;

export interface OpenAiLikeOptions {
  baseUrl: string;
  apiKey: string;
  model: string;
  providerLabel: string;
  timeoutMs?: number;
}

interface ChatChunk {
  model?: string;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
  choices?: Array<{
    message?: { content?: string };
    text?: string;
    finish_reason?: string | null;
  }>;
  error?: { message?: string };
}

/** Extracts text from either the chat or the legacy `text` variant. */
function extractText(chunk: ChatChunk): string {
  const choice = chunk?.choices?.[0];
  const content = choice?.message?.content;
  if (typeof content === 'string' && content.trim()) return content.trim();
  if (typeof choice?.text === 'string' && choice.text.trim()) return choice.text.trim();
  return '';
}

/**
 * Calls an OpenAI-compatible chat completions endpoint once.
 * Throws `AIUnavailableError` with a classified kind; the caller decides on
 * retry/fallback.
 */
export async function chatCompletions(
  req: GenerateRequest,
  opts: OpenAiLikeOptions,
): Promise<{ text: string; truncated: boolean; model?: string; usage?: AiTokenUsage }> {
  if (!opts.apiKey) {
    throw new AIUnavailableError('not_configured', `${opts.providerLabel} API key is not configured`);
  }

  let response: Response;
  try {
    response = await fetch(`${opts.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${opts.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: opts.model,
        max_tokens: req.maxOutputTokens ?? 1024,
        temperature: req.temperature ?? 0.2,
        messages: [{ role: 'user', content: req.prompt }],
      }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? req.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
  } catch (err) {
    throw new AIUnavailableError(
      classifyNetworkError(err),
      `${opts.providerLabel} request failed: ${(err as Error)?.message || 'network error'}`,
    );
  }

  const bodyText = await response.text().catch(() => '');
  if (!response.ok) {
    const parsed = safeParse<{ error?: { message?: string } }>(bodyText);
    const classified = classifyHttpError(response.status, bodyText);
    // Prefer vendor error message; never log raw request data.
    const message = parsed?.error?.message || classified.message;
    throw new AIUnavailableError(classified.kind, `${opts.providerLabel}: ${message}`, response.status);
  }

  const data = safeParse<ChatChunk>(bodyText);
  const text = extractText(data ?? {});
  if (!text) {
    // Some reasoning models can spend the whole output budget thinking and
    // return HTTP 200 with no user-visible text. Treat that as a transient
    // provider failure so the orchestrator can try the next model/provider.
    throw new AIUnavailableError('transient', `${opts.providerLabel} returned an empty response`);
  }
  const finishReason = data?.choices?.[0]?.finish_reason;
  const truncated =
    finishReason === 'length' || finishReason === 'max_tokens' || finishReason === 'MAX_TOKENS';
  return {
    text,
    truncated,
    ...(typeof data?.model === 'string' && data.model ? { model: data.model } : {}),
    ...(data?.usage ? {
      usage: {
        ...(typeof data.usage.prompt_tokens === 'number' ? { inputTokens: data.usage.prompt_tokens } : {}),
        ...(typeof data.usage.completion_tokens === 'number' ? { outputTokens: data.usage.completion_tokens } : {}),
        ...(typeof data.usage.total_tokens === 'number' ? { totalTokens: data.usage.total_tokens } : {}),
      },
    } : {}),
  };
}

function safeParse<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}
