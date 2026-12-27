import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  clientOptions: vi.fn(),
  generateContent: vi.fn(),
  recordOutcome: vi.fn(),
}));

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent: mocks.generateContent };
    constructor(options: unknown) {
      mocks.clientOptions(options);
    }
  },
}));

vi.mock('@/lib/ai/config', () => ({
  getProviderConfigs: () => [],
}));

vi.mock('@/lib/ai/health', () => ({
  isDown: () => false,
  recordOutcome: mocks.recordOutcome,
}));

import { GeminiProvider } from '@/lib/ai/providers/gemini';

describe('Gemini provider JSON mode', () => {
  beforeEach(() => {
    vi.stubEnv('GEMINI_API_KEY', 'test-gemini-key');
    mocks.clientOptions.mockReset();
    mocks.generateContent.mockReset().mockResolvedValue({
      text: '{"triples":[{"source":"OpenAI","relation":"develops","target":"GPT"}]}',
      candidates: [{ finishReason: 'STOP' }],
      usageMetadata: {
        promptTokenCount: 25,
        candidatesTokenCount: 40,
        totalTokenCount: 65,
      },
    });
    mocks.recordOutcome.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('requests application/json for the AI Entity Graph operation', async () => {
    const provider = new GeminiProvider();
    const result = await provider.generateText({
      model: 'gemini-3.5-flash-lite',
      prompt: 'Extract explicit entity relationships.',
      maxOutputTokens: 900,
      usageContext: {
        operation: 'free_tool_ai_entity_graph',
        source: 'free-tool',
      },
    });

    expect(result.text).toContain('"triples"');
    expect(mocks.clientOptions).toHaveBeenCalledWith({
      apiKey: 'test-gemini-key',
      vertexai: false,
    });
    expect(mocks.generateContent).toHaveBeenCalledWith({
      model: 'gemini-3.5-flash-lite',
      contents: 'Extract explicit entity relationships.',
      config: {
        temperature: 0.2,
        maxOutputTokens: 900,
        responseMimeType: 'application/json',
        httpOptions: {
          timeout: 15_000,
          retryOptions: { attempts: 1 },
        },
      },
    });
  });

  it('passes the orchestrator timeout to the SDK HTTP client and disables hidden retries', async () => {
    const provider = new GeminiProvider();

    await provider.generateText({
      model: 'gemini-3.5-flash-lite',
      prompt: 'Rewrite this paragraph.',
      maxOutputTokens: 400,
      timeoutMs: 4321,
      usageContext: {
        operation: 'article_generation_section',
        source: 'background',
      },
    });

    expect(mocks.generateContent).toHaveBeenCalledWith(expect.objectContaining({
      config: expect.objectContaining({
        httpOptions: {
          timeout: 4321,
          retryOptions: { attempts: 1 },
        },
      }),
    }));
  });

  it('classifies rejected API requests as an invalid provider for failover', async () => {
    const provider = new GeminiProvider();
    const error = Object.assign(new Error('Bad Request'), { status: 400 });
    mocks.generateContent.mockRejectedValue(error);

    await expect(provider.generateText({
      model: 'gemini-3.5-flash-lite',
      prompt: 'Generate one section.',
      maxOutputTokens: 400,
    })).rejects.toMatchObject({
      name: 'AIUnavailableError',
      kind: 'invalid',
      status: 400,
    });

    expect(mocks.recordOutcome).toHaveBeenCalledWith('gemini', false);
  });

  it('does not force JSON output for ordinary text-generation operations', async () => {
    const provider = new GeminiProvider();
    await provider.generateText({
      model: 'gemini-3.5-flash-lite',
      prompt: 'Rewrite this paragraph.',
      maxOutputTokens: 400,
      usageContext: {
        operation: 'free_tool_ai_rewriter',
        source: 'free-tool',
      },
    });

    expect(mocks.generateContent).toHaveBeenCalledWith(expect.objectContaining({
      model: 'gemini-3.5-flash-lite',
      config: expect.objectContaining({
        temperature: 0.2,
        maxOutputTokens: 400,
      }),
    }));
    const request = mocks.generateContent.mock.calls[0][0];
    expect(request.config.responseMimeType).toBeUndefined();
  });
});
