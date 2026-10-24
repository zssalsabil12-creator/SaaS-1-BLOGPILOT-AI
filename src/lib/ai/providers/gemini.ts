/**
 * LEGACY provider: Google Gemini (retained for compatibility with existing
 * deployments that already hold a GEMINI_API_KEY). This is NOT the default —
 * it is the final fallback behind Cloudflare (primary), Groq and OpenRouter.
 *
 * Uses the @google/generative-ai SDK. Contains the model ladder + budget
 * escalation + self-healing carried over from the historical implementation,
 * now expressed as an AIProvider adapter.
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import { AIUnavailableError, classifyNetworkError } from '@/lib/ai/errors';
import { getProviderConfigs } from '@/lib/ai/config';
import { isDown, recordOutcome, setHealth } from '@/lib/ai/health';
import type { AIProvider, GenerateRequest, GenerateResult, ProviderStatus } from '@/lib/ai/types';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';

const DEFAULT_MAX_TOKENS = 1024;
const MAX_ESCALATION_TOKENS = 8192;
const CALL_TIMEOUT_MS = 60_000;
const MAX_RETRIES = 2;
const RETRY_BASE_DELAY_MS = 800;

function key(): string | undefined {
  const primary = process.env.GEMINI_API_KEY;
  const legacyGoogle = process.env.GOOGLE_GENERATIVE_API_KEY;
  const resolved = primary || (legacyGoogle && legacyGoogle.trim()) || undefined;
  return resolved && resolved.trim() ? resolved.trim() : undefined;
}

interface ModelCallResult {
  text: string | null;
  finishReason?: string;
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

function isTransientMessage(msg: string): boolean {
  return /429|rate.?limit|quota|timeout|aborted|ECONNRESET|ETIMEDOUT|ENOTFOUND|fetch failed|internal|unavailable|overloaded/i.test(msg);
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

  private async callModelOnce(modelName: string, prompt: string, maxOutputTokens: number): Promise<ModelCallResult> {
    const client = this.getClient();
    if (!client) throw new AIUnavailableError('not_configured', 'Gemini API key is not configured');

    const model = client.getGenerativeModel({
      model: modelName,
      generationConfig: { temperature: 0.2, maxOutputTokens },
    });

    return Promise.race([
      model.generateContent(prompt).then((result) => ({
        text: extractText(result),
        finishReason: extractFinishReason(result),
      })),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error(`Gemini request timed out after ${CALL_TIMEOUT_MS}ms`)), CALL_TIMEOUT_MS),
      ),
    ]);
  }

  async generateText(request: GenerateRequest): Promise<GenerateResult> {
    if (isDown('gemini')) {
      throw new AIUnavailableError('transient', 'Gemini is in a cooldown window');
    }
    const base = request.maxOutputTokens ?? DEFAULT_MAX_TOKENS;
    const out = await this.withModels(request.prompt, Math.min(base, MAX_ESCALATION_TOKENS));
    if (!out) {
      throw new AIUnavailableError('transient', 'All configured Gemini models failed');
    }
    return { text: out.text, truncated: out.truncated, provider: 'gemini', model: out.model };
  }

  private async withModels(
    prompt: string,
    maxOutputTokens: number,
  ): Promise<{ text: string; truncated: boolean; model: string } | null> {
    // Reuse the historical per-model down memory keyed by model name.
    const modelDown = new Map<string, number>();
    const down = (m: string) => {
      const e = modelDown.get(m);
      return !!e && Date.now() < e;
    };

    const deadlineMs = Number(process.env.AI_TOTAL_DEADLINE_MS) || 150_000;
    const deadline = Date.now() + deadlineMs;
    let lastError: unknown = null;
    let sawQuota = false;

    for (const modelName of this.models) {
      if (Date.now() > deadline) break;
      if (down(modelName)) continue;
      let budget = maxOutputTokens;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (Date.now() > deadline) break;
        try {
          const out = await this.callModelOnce(modelName, prompt, budget);
          if (!out.text || out.text.length === 0) break;
          const truncated = out.finishReason === 'MAX_TOKENS';
          if (truncated && budget < MAX_ESCALATION_TOKENS) {
            budget = Math.min(budget * 2, MAX_ESCALATION_TOKENS);
            continue;
          }
          recordOutcome('gemini', true);
          return { text: out.text, truncated, model: modelName };
        } catch (error) {
          lastError = error;
          const msg = String(getErrorMessage(error, ''));
          if (error instanceof AIUnavailableError && error.kind !== 'transient') {
            if (error.kind === 'quota') sawQuota = true;
            throw error;
          }
          if (/429|quota|resource.?exhausted|insufficient/i.test(msg)) {
            sawQuota = true;
            break;
          }
          if (isTransientMessage(msg) && attempt < MAX_RETRIES) {
            await new Promise((r) => setTimeout(r, RETRY_BASE_DELAY_MS * Math.pow(2, attempt)));
            continue;
          }
          break;
        }
      }
      modelDown.set(modelName, Date.now() + Number(process.env.AI_MODEL_HEALTH_TTL_SEC || 900) * 1000);
    }

    if (lastError) {
      recordOutcome('gemini', false);
      if (sawQuota) throw new AIUnavailableError('quota', 'Gemini usage quota exhausted');
      const asErr = lastError as Error;
      throw new AIUnavailableError(
        classifyNetworkError(lastError),
        asErr?.message || 'Gemini generation failed',
      );
    }
    return null;
  }
}
