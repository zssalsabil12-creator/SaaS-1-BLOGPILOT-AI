/**
 * FALLBACK 2 provider: OpenRouter free tier.
 *
 * OpenAI-compatible gateway; reached over the shared chat-completions client.
 * We use `:free` models (the `openrouter/free:auto` router would otherwise be a
 * good all-in-one). Free-tier rate limits (~20 RPM / 50 RPD without a top-up)
 * are respected — on 429/402 we fall through to the next provider.
 */

import { AIUnavailableError } from '@/lib/ai/errors';
import { chatCompletions } from '@/lib/ai/http';
import type { AIProvider, GenerateRequest, GenerateResult, ProviderStatus } from '@/lib/ai/types';
import { getProviderConfigs } from '@/lib/ai/config';

const BASE_URL = 'https://openrouter.ai/api/v1';

function key(): string | undefined {
  const k = process.env.OPENROUTER_API_KEY;
  return k && k.trim() ? k.trim() : undefined;
}

export class OpenRouterProvider implements AIProvider {
  readonly id = 'openrouter' as const;

  get models(): string[] {
    return getProviderConfigs().find((c) => c.id === 'openrouter')?.models ?? [];
  }

  isConfigured(): boolean {
    return !!key();
  }

  async healthCheck(): Promise<ProviderStatus> {
    const cfg = getProviderConfigs().find((c) => c.id === 'openrouter');
    if (!cfg?.enabled) return 'not_configured';
    const apiKey = key();
    if (!apiKey) return 'not_configured';
    try {
      const res = await fetch('https://openrouter.ai/api/v1/models?limit=1', {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(5_000),
      });
      if (res.ok) return 'configured';
      return res.status === 401 || res.status === 403 ? 'invalid' : 'temporarily_unavailable';
    } catch {
      return 'temporarily_unavailable';
    }
  }

  async generateText(request: GenerateRequest): Promise<GenerateResult> {
    const apiKey = key();
    if (!apiKey) {
      throw new AIUnavailableError('not_configured', 'OPENROUTER_API_KEY is not configured');
    }
    const model = request.model ?? this.models[0];
    if (!model) throw new AIUnavailableError('not_configured', 'No OpenRouter model configured');

    const out = await chatCompletions(request, {
      baseUrl: BASE_URL,
      apiKey,
      model,
      providerLabel: 'OpenRouter',
      ...(request.timeoutMs ? { timeoutMs: request.timeoutMs } : {}),
      ...(request.usageContext?.source === 'free-tool'
        ? { timeoutMs: Number(process.env.AI_FREE_TOOL_REQUEST_TIMEOUT_MS) || 15_000 }
        : {}),
    });

    return {
      text: out.text,
      truncated: out.truncated,
      provider: 'openrouter',
      model: out.model || model,
      ...(out.usage ? { usage: out.usage } : {}),
    };
  }
}
