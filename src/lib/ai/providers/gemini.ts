/**
 * LEGACY provider: Google Gemini (retained for compatibility with existing
 * deployments that already hold a GEMINI_API_KEY). This is NOT the default —
 * it is the final fallback behind Cloudflare (primary), Groq and OpenRouter.
 *
 * Uses the @google/generative-ai SDK. The orchestrator owns model selection,
 * retries and provider fallback so each network call is metered exactly once.
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import { AIUnavailableError, classifyNetworkError } from '@/lib/ai/errors';
import { getProviderConfigs } from '@/lib/ai/config';
import { isDown, recordOutcome } from '@/lib/ai/health';
import type { AIProvider, AiTokenUsage, GenerateRequest, GenerateResult, ProviderStatus } from '@/lib/ai/types';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';

const DEFAULT_MAX_TOKENS = 1024;
const CALL_TIMEOUT_MS = 60_000;

function key(): string | undefined {
  const primary = process.env.GEMINI_API_KEY;
  const legacyGoogle = process.env.GOOGLE_GENERATIVE_API_KEY;
  const resolved = primary || (legacyGoogle && legacyGoogle.trim()) || undefined;
  return resolved && resolved.trim() ? resolved.trim() : undefined;
}

interface ModelCallResult {
  text: string | null;
  finishReason?: string;
  usage?: AiTokenUsage;
}

function extractText(result: unknown): string | null {
  const r = result as any;
  if (!r) return null;
  if (typeof r === 'string') return r.trim();
  if (r?.response?.text) {
    const t = typeof r.response.text === 'function' ? r.response.text() : r.response.text;
    return typeof t === 'string' ? t.trim() : null;
  }
  if (r?.text) {
    if (typeof r.text === 'function') return r.text().trim();
    if (typeof r.text === 'string') return r.text.trim();
  }
  const c =
    r?.candidates?.[0]?.content?.parts?.[0]?.text ||
    r?.candidates?.[0]?.content?.text ||
    r?.choices?.[0]?.message?.content ||
    r?.choices?.[0]?.text;
  return c ? String(c).trim() : null;
}

function extractFinishReason(result: unknown): string | undefined {
  const r = result as any;
  return (
    r?.response?.candidates?.[0]?.finishReason ||
    r?.candidates?.[0]?.finishReason ||
    undefined
  );
}

/**
 * Gemini separates candidate output tokens from internal reasoning tokens.
 * Both are billed as output, so combine them before cost estimation. Tool-use
 * prompt tokens are counted as input. Without this normalization, reasoning
 * models would appear materially cheaper than their invoice.
 */
export function extractGeminiUsage(result: unknown): AiTokenUsage | undefined {
  const r = result as any;
  const usage = r?.response?.usageMetadata ?? r?.usageMetadata;
  if (!usage || typeof usage !== 'object') return undefined;

  const promptTokens = usage.promptTokenCount ?? usage.prompt_token_count;
  const toolPromptTokens = usage.toolUsePromptTokenCount ?? usage.tool_use_prompt_token_count;
  const candidateTokens =
    usage.candidatesTokenCount ?? usage.candidateTokenCount ?? usage.completionTokenCount;
  const thoughtsTokens = usage.thoughtsTokenCount ?? usage.thoughts_token_count;
  const totalTokens = usage.totalTokenCount ?? usage.total_token_count;

  const inputParts = [promptTokens, toolPromptTokens].filter(
    (value): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0,
  );
  const outputParts = [candidateTokens, thoughtsTokens].filter(
    (value): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0,
  );
  const hasTotal = typeof totalTokens === 'number' && Number.isFinite(totalTokens) && totalTokens >= 0;

  if (inputParts.length === 0 && outputParts.length === 0 && !hasTotal) return undefined;

  const inputTokens = inputParts.reduce((sum, value) => sum + value, 0);
  const outputTokens = outputParts.reduce((sum, value) => sum + value, 0);
  return {
    ...(inputParts.length ? { inputTokens } : {}),
    ...(outputParts.length ? { outputTokens } : {}),
    ...(hasTotal ? { totalTokens } : {}),
  };
}

export class GeminiProvider implements AIProvider {
  readonly id = 'gemini' as const;

  get models(): string[] {
    return getProviderConfigs().find((c) => c.id === 'gemini')?.models ?? [];
  }

  isConfigured(): boolean {
    return !!key();
  }

  async healthCheck(): Promise<ProviderStatus> {
    const cfg = getProviderConfigs().find((c) => c.id === 'gemini');
    if (!cfg?.enabled) return 'not_configured';
    const apiKey = key();
    if (!apiKey) return 'not_configured';
    try {
      const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', {
        headers: { 'x-goog-api-key': apiKey },
        signal: AbortSignal.timeout(5_000),
      });
      if (res.ok) return 'configured';
      return res.status === 401 || res.status === 403 || res.status === 400
        ? 'invalid'
        : 'temporarily_unavailable';
    } catch {
      return 'temporarily_unavailable';
    }
  }

  private getClient(): GoogleGenerativeAI | null {
    const apiKey = key();
    return apiKey ? new GoogleGenerativeAI(apiKey) : null;
  }

  private async callModelOnce(
    modelName: string,
    prompt: string,
    maxOutputTokens: number,
    timeoutMs = CALL_TIMEOUT_MS,
    responseMimeType?: 'application/json',
  ): Promise<ModelCallResult> {
    const client = this.getClient();
    if (!client) throw new AIUnavailableError('not_configured', 'Gemini API key is not configured');

    const model = client.getGenerativeModel({
      model: modelName,
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens,
        ...(responseMimeType ? { responseMimeType } : {}),
      },
    });

    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        model.generateContent(prompt).then((result) => ({
          text: extractText(result),
          finishReason: extractFinishReason(result),
          usage: extractGeminiUsage(result),
        })),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(
            () => reject(new Error(`Gemini request timed out after ${timeoutMs}ms`)),
            timeoutMs,
          );
        }),
      ]);
    } finally {
      // Successful Gemini responses should not leave a live timer keeping a
      // Netlify function warm for the full 15s/60s request timeout.
      if (timeoutId !== undefined) clearTimeout(timeoutId);
    }
  }

  async generateText(request: GenerateRequest): Promise<GenerateResult> {
    if (isDown('gemini')) {
      throw new AIUnavailableError('transient', 'Gemini is in a cooldown window');
    }

    // The orchestrator supplies one explicit model per attempt and owns the
    // retry/fallback ladder. Do not silently rotate through other models or
    // internally repeat paid API calls here: this keeps the free-tool model
    // allowlist enforceable and one ledger/quota unit equal to one API call.
    const modelName = request.model ?? this.models[0];
    if (!modelName) {
      throw new AIUnavailableError('not_configured', 'No Gemini model configured');
    }

    try {
      const timeoutMs = request.timeoutMs ?? (request.usageContext?.source === 'free-tool'
        ? (Number(process.env.AI_FREE_TOOL_REQUEST_TIMEOUT_MS) || 15_000)
        : CALL_TIMEOUT_MS);
      const out = await this.callModelOnce(
        modelName,
        request.prompt,
        Math.min(request.maxOutputTokens ?? DEFAULT_MAX_TOKENS, 8192),
        timeoutMs,
        request.usageContext?.operation === 'free_tool_ai_entity_graph'
          ? 'application/json'
          : undefined,
      );
      if (!out.text) {
        throw new AIUnavailableError('transient', 'Gemini returned an empty response');
      }

      recordOutcome('gemini', true);
      return {
        text: out.text,
        truncated: out.finishReason === 'MAX_TOKENS',
        provider: 'gemini',
        model: modelName,
        ...(out.usage ? { usage: out.usage } : {}),
      };
    } catch (error) {
      recordOutcome('gemini', false);
      if (error instanceof AIUnavailableError) throw error;

      const message = getErrorMessage(error, 'Gemini generation failed');
      const status = getErrorStatus(error);
      if (/429|quota|resource.?exhausted|insufficient/i.test(message) || status === 429 || status === 402) {
        throw new AIUnavailableError('quota', 'Gemini usage quota exhausted', status);
      }
      // Match the health probe: Google 400/401/403 responses indicate that
      // the configured key or request configuration is not accepted. Treat
      // these as provider failures so the orchestrator immediately skips
      // Gemini instead of trying every model with the same rejected request.
      if (status === 400 || status === 401 || status === 403) {
        throw new AIUnavailableError('invalid', 'Gemini rejected the configured API request', status);
      }
      throw new AIUnavailableError(classifyNetworkError(error), message, status);
    }
  }
}
