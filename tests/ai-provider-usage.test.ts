import { describe, expect, it } from 'vitest';
import { extractGeminiUsage } from '@/lib/ai/providers/gemini';

describe('Gemini usage normalization', () => {
  it('includes billed reasoning tokens in output usage', () => {
    const usage = extractGeminiUsage({
      response: {
        usageMetadata: {
          promptTokenCount: 100,
          candidatesTokenCount: 20,
          thoughtsTokenCount: 30,
          totalTokenCount: 150,
        },
      },
    });

    expect(usage).toEqual({
      inputTokens: 100,
      outputTokens: 50,
      totalTokens: 150,
    });
  });

  it('counts tool-use prompt tokens as input', () => {
    const usage = extractGeminiUsage({
      usageMetadata: {
        promptTokenCount: 100,
        toolUsePromptTokenCount: 12,
        candidatesTokenCount: 20,
        thoughtsTokenCount: 8,
        totalTokenCount: 140,
      },
    });

    expect(usage).toEqual({
      inputTokens: 112,
      outputTokens: 28,
      totalTokens: 140,
    });
  });

  it('supports snake_case metadata and returns undefined when usage is absent', () => {
    expect(extractGeminiUsage({
      usageMetadata: {
        prompt_token_count: 17,
        candidateTokenCount: 4,
        thoughts_token_count: 3,
        total_token_count: 24,
      },
    })).toEqual({
      inputTokens: 17,
      outputTokens: 7,
      totalTokens: 24,
    });
    expect(extractGeminiUsage({ text: 'no usage metadata' })).toBeUndefined();
  });
});
