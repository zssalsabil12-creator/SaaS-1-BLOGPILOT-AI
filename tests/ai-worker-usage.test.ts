import { describe, expect, it, vi } from 'vitest';
import worker, { normalizeUsage } from '../workers/ai-worker/src/index';

describe('Cloudflare Worker usage normalization', () => {
  it('includes billed reasoning and tool-use tokens', () => {
    expect(normalizeUsage({
      prompt_tokens: 100,
      completion_tokens: 20,
      thoughtsTokenCount: 30,
      toolUsePromptTokenCount: 5,
      total_tokens: 155,
    })).toEqual({
      inputTokens: 105,
      outputTokens: 50,
      totalTokens: 155,
    });
  });

  it('accepts Workers AI camelCase usage metadata', () => {
    expect(normalizeUsage({
      promptTokenCount: 100,
      candidatesTokenCount: 20,
      thoughtsTokenCount: 30,
      totalTokenCount: 150,
    })).toEqual({
      inputTokens: 100,
      outputTokens: 50,
      totalTokens: 150,
    });
  });

  it('returns undefined when the provider reports no usage', () => {
    expect(normalizeUsage({})).toBeUndefined();
  });

  it('returns normalized billable usage from the authenticated generate route', async () => {
    const aiRun = vi.fn().mockResolvedValue({
      response: 'Generated result',
      usage: {
        prompt_tokens: 100,
        completion_tokens: 20,
        thoughtsTokenCount: 30,
        toolUsePromptTokenCount: 5,
        total_tokens: 155,
      },
    });
    const request = new Request('https://worker.example/generate', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer test-secret',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: '@cf/zai-org/glm-4.7-flash',
        prompt: 'A short test prompt',
      }),
    });
    const response = await worker.fetch(request, {
      AI: { run: aiRun },
      AI_WORKER_TOKEN: 'test-secret',
    } as any);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      ok: true,
      usage: { inputTokens: 105, outputTokens: 50, totalTokens: 155 },
    });
    expect(aiRun).toHaveBeenCalledTimes(1);
  });
});
