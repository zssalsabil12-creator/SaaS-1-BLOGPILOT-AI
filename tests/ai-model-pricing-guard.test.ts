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

describe('AI model pricing guard', () => {
  it('blocks unpriced paid model overrides before provider network calls', async () => {
    for (const key of envKeys) savedEnv.set(key, process.env[key]);
    process.env.AI_PROVIDER_ORDER = 'openrouter';
    process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
    process.env.AI_OPENROUTER_MODELS = 'openai/model-without-a-price';
    delete process.env.AI_OPENROUTER_ENABLED;
    delete process.env.GROQ_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GOOGLE_GENERATIVE_API_KEY;
    delete process.env.AI_CLOUDFLARE_WORKER_URL;
    delete process.env.AI_CLOUDFLARE_WORKER_TOKEN;
    setHealth('openrouter', 'configured');

    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(generate({
      prompt: 'This must not reach an unpriced paid model.',
    })).rejects.toMatchObject({ name: 'AIUnavailableError' });

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
