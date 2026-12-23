import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getGenerativeModel: vi.fn(),
  generateContent: vi.fn(),
  recordOutcome: vi.fn(),
}));

vi.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: class {
    getGenerativeModel(options: unknown) {
      mocks.getGenerativeModel(options);
      return { generateContent: mocks.generateContent };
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
    mocks.getGenerativeModel.mockReset();
    mocks.generateContent.mockReset().mockResolvedValue({
      response: {
        text: () => '{"triples":[{"source":"OpenAI","relation":"develops","target":"GPT"}]}',
        candidates: [{ finishReason: 'STOP' }],
      },
    });
    mocks.recordOutcome.mockReset();
  });

  afterEach(() => {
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
    expect(mocks.getGenerativeModel).toHaveBeenCalledWith({
      model: 'gemini-3.5-flash-lite',
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 900,
        responseMimeType: 'application/json',
      },
    });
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

    expect(mocks.getGenerativeModel).toHaveBeenCalledWith({
      model: 'gemini-3.5-flash-lite',
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 400,
      },
    });
  });
});
