import { afterEach, describe, expect, it, vi } from 'vitest';
import { chatCompletions } from '@/lib/ai/http';
import { getProviderConfigs } from '@/lib/ai/config';

const options = {
  baseUrl: 'https://openrouter.ai/api/v1',
  apiKey: 'test-api-key',
  model: 'openrouter/free',
  providerLabel: 'OpenRouter',
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('OpenAI-compatible AI provider client', () => {
  it('returns visible text and the concrete model selected by a router', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        model: 'recursive/flint-v1.1:free',
        choices: [{
          message: { content: 'BlogPilot text generation works.' },
          finish_reason: 'stop',
        }],
      }), { status: 200, headers: { 'content-type': 'application/json' } }),
    ));

    const result = await chatCompletions(
      { prompt: 'Confirm the service works.', maxOutputTokens: 100 },
      options,
    );

    expect(result).toEqual({
      text: 'BlogPilot text generation works.',
      truncated: false,
      model: 'recursive/flint-v1.1:free',
    });
  });

  it('treats an empty HTTP 200 response as transient so failover can continue', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        model: 'nvidia/nemotron-3.5-lightning:free',
        choices: [{
          message: { content: '' },
          finish_reason: 'length',
        }],
      }), { status: 200, headers: { 'content-type': 'application/json' } }),
    ));

    await expect(chatCompletions({ prompt: 'Write a paragraph.' }, options))
      .rejects.toMatchObject({
        name: 'AIUnavailableError',
        kind: 'transient',
      });
  });

  it('normalizes provider-reported token usage for cost accounting', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        model: 'recursive/flint-v1.1:free',
        usage: { prompt_tokens: 123, completion_tokens: 45, total_tokens: 168 },
        choices: [{
          message: { content: 'Token usage was returned.' },
          finish_reason: 'stop',
        }],
      }), { status: 200, headers: { 'content-type': 'application/json' } }),
    ));

    const result = await chatCompletions(
      { prompt: 'Test usage metadata.', maxOutputTokens: 100 },
      options,
    );

    expect(result.usage).toEqual({
      inputTokens: 123,
      outputTokens: 45,
      totalTokens: 168,
    });
  });

  it('classifies provider throttling as transient for automatic failover', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        error: { message: 'Upstream provider is rate limited.' },
      }), { status: 429, headers: { 'content-type': 'application/json' } }),
    ));

    await expect(chatCompletions({ prompt: 'Write a paragraph.' }, options))
      .rejects.toMatchObject({
        name: 'AIUnavailableError',
        kind: 'transient',
        status: 429,
      });
  });
});

describe('OpenRouter free model defaults', () => {
  it('uses the live free router before concrete free-model fallbacks', () => {
    const saved = {
      openrouter: process.env.OPENROUTER_API_KEY,
      models: process.env.AI_OPENROUTER_MODELS,
      enabled: process.env.AI_OPENROUTER_ENABLED,
      cloudflareUrl: process.env.AI_CLOUDFLARE_WORKER_URL,
      cloudflareToken: process.env.AI_CLOUDFLARE_WORKER_TOKEN,
      groq: process.env.GROQ_API_KEY,
    };

    try {
      process.env.OPENROUTER_API_KEY = 'test-api-key';
      delete process.env.AI_OPENROUTER_MODELS;
      delete process.env.AI_OPENROUTER_ENABLED;
      delete process.env.AI_CLOUDFLARE_WORKER_URL;
      delete process.env.AI_CLOUDFLARE_WORKER_TOKEN;
      delete process.env.GROQ_API_KEY;

      const config = getProviderConfigs().find((provider) => provider.id === 'openrouter');
      expect(config?.enabled).toBe(true);
      expect(config?.models).toEqual([
        'recursive/flint-v1.1:free',
        'openrouter/free',
        'nvidia/nemotron-3.5-lightning:free',
        'google/gemma-4-31b-it:free',
      ]);
    } finally {
      if (saved.openrouter === undefined) delete process.env.OPENROUTER_API_KEY;
      else process.env.OPENROUTER_API_KEY = saved.openrouter;
      if (saved.models === undefined) delete process.env.AI_OPENROUTER_MODELS;
      else process.env.AI_OPENROUTER_MODELS = saved.models;
      if (saved.enabled === undefined) delete process.env.AI_OPENROUTER_ENABLED;
      else process.env.AI_OPENROUTER_ENABLED = saved.enabled;
      if (saved.cloudflareUrl === undefined) delete process.env.AI_CLOUDFLARE_WORKER_URL;
      else process.env.AI_CLOUDFLARE_WORKER_URL = saved.cloudflareUrl;
      if (saved.cloudflareToken === undefined) delete process.env.AI_CLOUDFLARE_WORKER_TOKEN;
      else process.env.AI_CLOUDFLARE_WORKER_TOKEN = saved.cloudflareToken;
      if (saved.groq === undefined) delete process.env.GROQ_API_KEY;
      else process.env.GROQ_API_KEY = saved.groq;
    }
  });
});
