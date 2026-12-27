import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/ai/spend-budget', () => ({
  reserveAiSpend: vi.fn(async (params: any) => ({
    ids: [],
    provider: params.provider,
    requestedModel: params.model,
    reservedMicros: 0,
    promptChars: params.promptChars,
    maxOutputTokens: params.maxOutputTokens ?? 1024,
  })),
  settleAiSpend: vi.fn(async () => undefined),
}));

import { generate, generateStream } from '@/lib/ai/orchestrator';
import { reserveAiSpend, settleAiSpend } from '@/lib/ai/spend-budget';
import { setHealth } from '@/lib/ai/health';
import { getProviderConfigs } from '@/lib/ai/config';

const envKeys = [
  'AI_PROVIDER_ORDER',
  'AI_PROVIDER_BUDGET_MS',
  'AI_PROVIDER_REQUEST_TIMEOUT_MS',
  'AI_TOTAL_DEADLINE_MS',
  'AI_CLOUDFLARE_ENABLED',
  'AI_OPENROUTER_MODELS',
  'AI_OPENROUTER_ENABLED',
  'AI_GROQ_ENABLED',
  'AI_GROQ_MODELS',
  'AI_CLOUDFLARE_MODELS',
  'AI_GEMINI_MODELS',
  'AI_GEMINI_ENABLED',
  'OPENROUTER_API_KEY',
  'GROQ_API_KEY',
  'GEMINI_API_KEY',
  'GOOGLE_GENERATIVE_API_KEY',
  'AI_CLOUDFLARE_WORKER_URL',
  'AI_CLOUDFLARE_WORKER_TOKEN',
] as const;

const savedEnv = new Map<string, string | undefined>();

afterEach(() => {
  vi.unstubAllGlobals();
  for (const key of envKeys) {
    const previous = savedEnv.get(key);
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  }
  savedEnv.clear();
});

describe('AI orchestrator model attribution', () => {
  it('never sends public free-tool requests to paid Groq or paid OpenRouter model overrides', async () => {
    for (const key of envKeys) savedEnv.set(key, process.env[key]);
    process.env.AI_PROVIDER_ORDER = 'groq,openrouter';
    process.env.GROQ_API_KEY = 'test-groq-key';
    process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
    process.env.AI_OPENROUTER_MODELS = 'openai/paid-model';
    delete process.env.AI_OPENROUTER_ENABLED;
    delete process.env.AI_GROQ_ENABLED;
    delete process.env.AI_CLOUDFLARE_WORKER_URL;
    delete process.env.AI_CLOUDFLARE_WORKER_TOKEN;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_GENERATIVE_API_KEY;

    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(generate({
      prompt: 'Use only free model providers.',
      usageContext: { operation: 'free_tool_test', source: 'free-tool' },
    })).rejects.toMatchObject({ name: 'AIUnavailableError' });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps public free-tool Gemini routing on Flash-Lite, not standard Flash', async () => {
    for (const key of envKeys) savedEnv.set(key, process.env[key]);
    process.env.AI_PROVIDER_ORDER = 'gemini';
    process.env.GEMINI_API_KEY = 'test-gemini-key';
    process.env.AI_GEMINI_MODELS = 'gemini-3.8-flash';
    process.env.AI_GEMINI_ENABLED = 'true';
    delete process.env.GOOGLE_GENERATIVE_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.GROQ_API_KEY;
    delete process.env.AI_CLOUDFLARE_WORKER_URL;
    delete process.env.AI_CLOUDFLARE_WORKER_TOKEN;

    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(generate({
      prompt: 'This request must only use an approved free model.',
      usageContext: { operation: 'free_tool_gemini_policy', source: 'free-tool' },
    })).rejects.toMatchObject({ name: 'AIUnavailableError' });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('prefers the dynamic OpenRouter free router in the default model ladder', () => {
    for (const key of envKeys) savedEnv.set(key, process.env[key]);
    process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
    delete process.env.AI_PROVIDER_ORDER;
    delete process.env.AI_OPENROUTER_MODELS;
    delete process.env.AI_OPENROUTER_ENABLED;

    const openRouter = getProviderConfigs().find((provider) => provider.id === 'openrouter');
    expect(openRouter?.models[0]).toBe('openrouter/free');
  });

  it('moves to the next provider after one transient OpenRouter failure', async () => {
    for (const key of envKeys) savedEnv.set(key, process.env[key]);
    process.env.AI_PROVIDER_ORDER = 'openrouter,cloudflare';
    process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
    process.env.AI_OPENROUTER_MODELS = 'openrouter/free';
    process.env.AI_OPENROUTER_ENABLED = 'true';
    process.env.AI_CLOUDFLARE_WORKER_URL = 'https://worker.example.test';
    process.env.AI_CLOUDFLARE_WORKER_TOKEN = 'test-worker-token';
    process.env.AI_CLOUDFLARE_MODELS = '@cf/zai-org/glm-4.7-flash';
    process.env.AI_CLOUDFLARE_ENABLED = 'true';
    process.env.AI_PROVIDER_BUDGET_MS = '1500';
    process.env.AI_PROVIDER_REQUEST_TIMEOUT_MS = '5000';
    process.env.AI_TOTAL_DEADLINE_MS = '3000';
    delete process.env.GROQ_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_GENERATIVE_API_KEY;
    setHealth('openrouter', 'configured');
    setHealth('cloudflare', 'configured');

    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      if (String(input).includes('openrouter.ai')) {
        return Promise.resolve(new Response(
          JSON.stringify({ error: { message: 'Temporary upstream failure' } }),
          { status: 503, headers: { 'content-type': 'application/json' } },
        ));
      }
      return Promise.resolve(new Response(JSON.stringify({
        ok: true,
        text: 'Fallback provider completed the request.',
        model: '@cf/zai-org/glm-4.7-flash',
      }), { status: 200, headers: { 'content-type': 'application/json' } }));
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await generate({ prompt: 'Create a concise response.' });

    expect(result.provider).toBe('cloudflare');
    expect(result.text).toBe('Fallback provider completed the request.');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0][0])).toContain('openrouter.ai');
    expect(String(fetchMock.mock.calls[1][0])).toContain('worker.example.test');
  });

  it('preserves the concrete model returned by a model router', async () => {
    for (const key of envKeys) savedEnv.set(key, process.env[key]);
    process.env.AI_PROVIDER_ORDER = 'openrouter';
    process.env.OPENROUTER_API_KEY = 'test-api-key';
    delete process.env.AI_OPENROUTER_MODELS;
    delete process.env.AI_OPENROUTER_ENABLED;
    delete process.env.GROQ_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_GENERATIVE_API_KEY;
    delete process.env.AI_CLOUDFLARE_WORKER_URL;
    delete process.env.AI_CLOUDFLARE_WORKER_TOKEN;
    setHealth('openrouter', 'configured');

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        model: 'recursive/flint-v1.1:free',
        choices: [{
          message: { content: 'A valid outline response.' },
          finish_reason: 'stop',
        }],
      }), { status: 200, headers: { 'content-type': 'application/json' } }),
    ));

    const result = await generate({ prompt: 'Create a concise outline.' });

    expect(result.text).toBe('A valid outline response.');
    expect(result.provider).toBe('openrouter');
    expect(result.model).toBe('recursive/flint-v1.1:free');
  });
  it('bounds provider calls to their budget and fails over before the overall deadline', async () => {
    for (const key of envKeys) savedEnv.set(key, process.env[key]);
    process.env.AI_PROVIDER_ORDER = 'openrouter,cloudflare';
    process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
    process.env.AI_OPENROUTER_MODELS = 'openrouter/free';
    process.env.AI_OPENROUTER_ENABLED = 'true';
    process.env.AI_CLOUDFLARE_WORKER_URL = 'https://worker.example.test';
    process.env.AI_CLOUDFLARE_WORKER_TOKEN = 'test-worker-token';
    process.env.AI_CLOUDFLARE_MODELS = '@cf/zai-org/glm-4.7-flash';
    process.env.AI_CLOUDFLARE_ENABLED = 'true';
    process.env.AI_PROVIDER_BUDGET_MS = '200';
    process.env.AI_PROVIDER_REQUEST_TIMEOUT_MS = '5000';
    process.env.AI_TOTAL_DEADLINE_MS = '3000';
    delete process.env.GROQ_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_GENERATIVE_API_KEY;
    setHealth('openrouter', 'configured');
    setHealth('cloudflare', 'configured');

    let openRouterSignal: AbortSignal | undefined;
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('openrouter.ai')) {
        openRouterSignal = init?.signal as AbortSignal;
        return new Promise<Response>((_resolve, reject) => {
          openRouterSignal?.addEventListener('abort', () => reject(new Error('request timed out')), { once: true });
        });
      }
      return Promise.resolve(new Response(JSON.stringify({
        ok: true,
        text: 'Fallback provider completed the request.',
        model: '@cf/zai-org/glm-4.7-flash',
      }), { status: 200, headers: { 'content-type': 'application/json' } }));
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await generate({ prompt: 'Create a concise response.' });

    expect(result.text).toBe('Fallback provider completed the request.');
    expect(result.provider).toBe('cloudflare');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(openRouterSignal?.aborted).toBe(true);
  });

  it('reserves and settles monthly AI spend for streaming provider calls', async () => {
    for (const key of envKeys) savedEnv.set(key, process.env[key]);
    process.env.AI_PROVIDER_ORDER = 'cloudflare';
    process.env.AI_CLOUDFLARE_WORKER_URL = 'https://worker.example.test';
    process.env.AI_CLOUDFLARE_WORKER_TOKEN = 'test-worker-token';
    process.env.AI_CLOUDFLARE_ENABLED = 'true';
    delete process.env.AI_CLOUDFLARE_MODELS;
    delete process.env.GROQ_API_KEY;
    delete process.env.OPENROUTER_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_GENERATIVE_API_KEY;
    setHealth('cloudflare', 'configured');

    const reserveMock = vi.mocked(reserveAiSpend);
    const settleMock = vi.mocked(settleAiSpend);
    reserveMock.mockClear();
    settleMock.mockClear();

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(
        'data: {"text":"Streamed result","done":false}\n\ndata: [DONE]\n\n',
        { status: 200, headers: { 'content-type': 'text/event-stream' } },
      ),
    ));

    let output = '';
    for await (const chunk of generateStream({
      prompt: 'Stream a short response.',
      maxOutputTokens: 64,
      usageContext: { operation: 'stream_test', userId: 'stream-user', source: 'app' },
    })) {
      output += chunk.text;
    }

    expect(output).toBe('Streamed result');
    expect(reserveMock).toHaveBeenCalledTimes(1);
    expect(settleMock).toHaveBeenCalledTimes(1);
    expect(settleMock).toHaveBeenCalledWith(
      expect.objectContaining({ ids: [] }),
      expect.objectContaining({ result: expect.objectContaining({ text: 'Streamed result' }) }),
    );
  });

});
