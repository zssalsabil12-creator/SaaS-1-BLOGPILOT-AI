import { afterEach, describe, expect, it, vi } from 'vitest';
import { generate } from '@/lib/ai/orchestrator';
import { setHealth } from '@/lib/ai/health';

const envKeys = [
  'AI_PROVIDER_ORDER',
  'AI_OPENROUTER_MODELS',
  'AI_OPENROUTER_ENABLED',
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
});
