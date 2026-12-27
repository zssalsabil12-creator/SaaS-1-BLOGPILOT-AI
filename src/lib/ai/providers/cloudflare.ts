/**
 * PRIMARY provider: Cloudflare Workers AI.
 *
 * The Next.js app never holds a Workers AI API key (zero manual rotation) and
 * never calls the Workers AI REST API directly. Instead it calls a dedicated
 * Cloudflare Worker (see /workers) that owns the `env.AI` binding. Requests to
 * that Worker are authenticated with an application-to-worker shared secret
 * carried as a bearer token. The Worker enforces payload validation, request
 * limits, timeouts and returns normalized responses + structured errors.
 *
 * Supports both non-streaming (POST /generate) and streaming (POST /stream).
 */

import { AIUnavailableError, classifyHttpError } from '@/lib/ai/errors';
import type {
  AIProvider,
  AiTokenUsage,
  GenerateRequest,
  GenerateResult,
  GenerateStreamChunk,
  ProviderStatus,
} from '@/lib/ai/types';
import { getProviderConfigs } from '@/lib/ai/config';

const DEFAULT_TIMEOUT_MS = 60_000;

function options() {
  const url = process.env.AI_CLOUDFLARE_WORKER_URL?.trim();
  const token = process.env.AI_CLOUDFLARE_WORKER_TOKEN?.trim();
  return { url, token };
}

interface WorkerResponse {
  ok?: boolean;
  text?: string;
  model?: string;
  truncated?: boolean;
  usage?: AiTokenUsage;
  gatewayLogId?: string;
  error?: string;
  code?: string;
}

export class CloudflareProvider implements AIProvider {
  readonly id = 'cloudflare' as const;

  get models(): string[] {
    return getProviderConfigs().find((c) => c.id === 'cloudflare')?.models ?? [];
  }

  isConfigured(): boolean {
    const { url, token } = options();
    return !!url && !!token;
  }

  async healthCheck(): Promise<ProviderStatus> {
    const cfg = getProviderConfigs().find((c) => c.id === 'cloudflare');
    if (!cfg?.enabled) return 'not_configured';
    try {
      const res = await this._callHealth();
      if (res.ok) return 'configured';
      if (res.status === 401) return 'invalid';
      return 'temporarily_unavailable';
    } catch {
      return 'temporarily_unavailable';
    }
  }

  private async _callHealth(): Promise<Response> {
    const { url, token } = options();
    if (!url || !token) throw new AIUnavailableError('not_configured', 'Cloudflare Worker not configured');
    return fetch(`${url.replace(/\/+$/, '')}/health`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5_000),
    });
  }

  async generateText(request: GenerateRequest): Promise<GenerateResult> {
    const { url, token } = options();
    if (!url || !token) {
      throw new AIUnavailableError('not_configured', 'Cloudflare Worker is not configured');
    }

    const model = request.model ?? this.models[0];
    if (!model) {
      throw new AIUnavailableError('not_configured', 'No Cloudflare model configured');
    }

    let response: Response;
    try {
      response = await fetch(`${url.replace(/\/+$/, '')}/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          model,
          prompt: request.prompt,
          maxOutputTokens: request.maxOutputTokens ?? 1024,
          temperature: request.temperature ?? 0.2,
        }),
        signal: AbortSignal.timeout(request.timeoutMs ?? (request.usageContext?.source === 'free-tool' ? (Number(process.env.AI_FREE_TOOL_REQUEST_TIMEOUT_MS) || 15_000) : DEFAULT_TIMEOUT_MS)),
      });
    } catch (err) {
      throw new AIUnavailableError('transient', `Cloudflare Worker unreachable: ${(err as Error)?.message || 'network error'}`);
    }

    const bodyText = await response.text().catch(() => '');
    if (!response.ok) {
      const data = safeParse<WorkerResponse>(bodyText);
      const classified = classifyHttpError(response.status, bodyText);
      throw new AIUnavailableError(
        classified.kind,
        `Cloudflare AI: ${data?.error || data?.code || classified.message}`,
        response.status,
      );
    }

    const data = safeParse<WorkerResponse>(bodyText);
    if (!data?.ok || typeof data.text !== 'string' || data.text.length === 0) {
      throw new AIUnavailableError('transient', 'Cloudflare Worker returned an empty response');
    }

    const truncated = data.truncated === true;
    return {
      text: data.text,
      truncated,
      provider: 'cloudflare',
      model: data.model || model,
      ...(data.usage ? { usage: data.usage } : {}),
      ...(data.gatewayLogId ? { gatewayLogId: data.gatewayLogId } : {}),
    };
  }

  async *generateStream(request: GenerateRequest): AsyncIterable<GenerateStreamChunk> {
    const { url, token } = options();
    if (!url || !token) {
      throw new AIUnavailableError('not_configured', 'Cloudflare Worker is not configured');
    }

    const model = request.model ?? this.models[0];
    if (!model) {
      throw new AIUnavailableError('not_configured', 'No Cloudflare model configured');
    }

    let response: Response;
    try {
      response = await fetch(`${url.replace(/\/+$/, '')}/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          model,
          prompt: request.prompt,
          maxOutputTokens: request.maxOutputTokens ?? 1024,
          temperature: request.temperature ?? 0.2,
        }),
        signal: AbortSignal.timeout(request.timeoutMs ?? (request.usageContext?.source === 'free-tool' ? (Number(process.env.AI_FREE_TOOL_REQUEST_TIMEOUT_MS) || 15_000) : DEFAULT_TIMEOUT_MS)),
      });
    } catch (err) {
      throw new AIUnavailableError('transient', `Cloudflare Worker unreachable: ${(err as Error)?.message || 'network error'}`);
    }

    if (!response.ok) {
      const bodyText = await response.text().catch(() => '');
      const data = safeParse<WorkerResponse>(bodyText);
      const classified = classifyHttpError(response.status, bodyText);
      throw new AIUnavailableError(
        classified.kind,
        `Cloudflare AI: ${data?.error || data?.code || classified.message}`,
        response.status,
      );
    }

    // Parse SSE stream from the Worker.
    const reader = response.body?.getReader();
    if (!reader) {
      throw new AIUnavailableError('transient', 'Cloudflare Worker returned no stream body');
    }

    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;

          if (trimmed === 'data: [DONE]') {
            yield { text: '', done: true };
            return;
          }

          const jsonStr = trimmed.startsWith('data: ') ? trimmed.slice(6) : trimmed;
          try {
            const parsed = JSON.parse(jsonStr) as { text?: string; done?: boolean };
            if (typeof parsed.text === 'string' && parsed.text.length > 0) {
              yield { text: parsed.text, done: false };
            }
          } catch {
            // Non-JSON SSE line — skip.
          }
        }
      }
    } finally {
      reader.releaseLock();
    }

    // If we exit the loop without [DONE], yield final marker.
    yield { text: '', done: true };
  }
}

function safeParse<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}
