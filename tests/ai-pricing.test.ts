import { describe, expect, it } from 'vitest';
import { estimateAiCost } from '@/lib/ai/pricing';

describe('AI cost estimation', () => {
  it('calculates Cloudflare GLM cost from provider-reported token usage', () => {
    const cost = estimateAiCost({
      provider: 'cloudflare',
      model: '@cf/zai-org/glm-4.7-flash',
      inputTokens: 100_000,
      outputTokens: 20_000,
      inputChars: 0,
      outputChars: 0,
    });

    expect(cost).toMatchObject({
      inputTokens: 100_000,
      outputTokens: 20_000,
      totalTokens: 120_000,
      estimatedCostMicros: 14_050,
      costMethod: 'provider_usage',
      tokenCountsEstimated: false,
    });
  });

  it('marks character-based token estimates explicitly', () => {
    const cost = estimateAiCost({
      provider: 'cloudflare',
      model: '@cf/zai-org/glm-4.7-flash',
      inputChars: 4_000,
      outputChars: 800,
    });

    expect(cost).toMatchObject({
      inputTokens: 1_000,
      outputTokens: 200,
      totalTokens: 1_200,
      estimatedCostMicros: 141,
      costMethod: 'character_estimate',
      tokenCountsEstimated: true,
    });
  });

  it('estimates Gemini Flash-Lite at the conservative paid-tier rate', () => {
    const cost = estimateAiCost({
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      inputTokens: 100_000,
      outputTokens: 20_000,
      inputChars: 0,
      outputChars: 0,
    });

    expect(cost.estimatedCostMicros).toBe(80_000);
    expect(cost.costMethod).toBe('provider_usage');
  });

  it('records catalog-priced OpenRouter free models at zero model cost', () => {
    const cost = estimateAiCost({
      provider: 'openrouter',
      model: 'recursive/flint-v1.1:free',
      requestedModel: 'openrouter/free',
      inputChars: 2_000,
      outputChars: 1_000,
    });

    expect(cost.estimatedCostMicros).toBe(0);
    expect(cost.costMethod).toBe('catalog_free');
  });

  it('does not invent a price for models missing from the price catalog', () => {
    const cost = estimateAiCost({
      provider: 'gemini',
      model: 'gemini-unknown-test-model',
      inputChars: 1_000,
      outputChars: 500,
    });

    expect(cost.estimatedCostMicros).toBeNull();
    expect(cost.costMethod).toBe('unpriced_model');
  });

  it('shows that the 3B Cloudflare fallback is cheaper than the 70B model', () => {
    const common = {
      inputTokens: 100_000,
      outputTokens: 20_000,
      inputChars: 0,
      outputChars: 0,
    };
    const small = estimateAiCost({
      ...common,
      provider: 'cloudflare',
      model: '@cf/meta/llama-3.2-3b-instruct',
    });
    const large = estimateAiCost({
      ...common,
      provider: 'cloudflare',
      model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    });

    expect(small.estimatedCostMicros).toBe(11_800);
    expect(large.estimatedCostMicros).toBe(74_360);
    expect(small.estimatedCostMicros!).toBeLessThan(large.estimatedCostMicros!);
  });
});
