/**
 * FALLBACK provider: Groq API.
 *
 * OpenAI-compatible; reached over the shared chat-completions client. The
 * configured production model may be billable. Public free-tool requests are
 * intentionally excluded from this provider by the orchestrator.
 */

import { AIUnavailableError } from '@/lib/ai/errors';
import { chatCompletions } from '@/lib/ai/http';
import type { AIProvider, GenerateRequest, GenerateResult, ProviderStatus } from '@/lib/ai/types';
import { getProviderConfigs } from '@/lib/ai/config';

const BASE_URL = 'https://api.groq.com/openai/v1';

function key(): string | undefined {
  const k = process.env.GROQ_API_KEY;
  return k && k.trim() ? k.trim() : undefined;
}

export class GroqProvider implements AIProvider {
  readonly id = 'groq' as const;

  get models(): string[] {
    return getProviderConfigs().find((c) => c.id === 'groq')?.models ?? [];
  }

  isConfigured(): boolean {
    return !!key();
  }

  async healthCheck(): Promise<ProviderStatus> {
    const cfg = getProviderConfigs().find((c) => c.id === 'groq');
    if (!cfg?.enabled) return 'not_configured';
    const apiKey = key();
    if (!apiKey) return 'not_configured';
    try {
      const res = await fetch('https://api.groq.com/openai/v1/models', {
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
      throw new AIUnavailableError('not_configured', 'GROQ_API_KEY is not configured');
    }
    const model = request.model ?? this.models[0];
    if (!model) throw new AIUnavailableError('not_configured', 'No Groq model configured');

    const out = await chatCompletions(request, {
      baseUrl: BASE_URL,
      apiKey,
      model,
      providerLabel: 'Groq',
      ...(request.timeoutMs ? { timeoutMs: request.timeoutMs } : {}),
    });

    return {
      text: out.text,
      truncated: out.truncated,
      provider: 'groq',
      model: out.model || model,
      ...(out.usage ? { usage: out.usage } : {}),
    };
  }
}
