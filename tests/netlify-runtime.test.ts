import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import proxy from '@/proxy';
import { getArticleGenerationWorkerEndpoint, isArticleGenerationWorkerDispatchConfigured, isNetlifyFunctionRuntime, requiresBackgroundArticleGeneration } from '@/lib/netlify-runtime';

describe('isNetlifyFunctionRuntime', () => {
  it('detects Netlify during build when NETLIFY is true', () => {
    expect(isNetlifyFunctionRuntime({ NETLIFY: 'true' })).toBe(true);
  });

  it('detects deployed Netlify Functions using SITE_ID', () => {
    expect(isNetlifyFunctionRuntime({ SITE_ID: 'site-id' })).toBe(true);
  });

  it('does not treat an unrelated production host as Netlify', () => {
    expect(isNetlifyFunctionRuntime({})).toBe(false);
    expect(isNetlifyFunctionRuntime({ NETLIFY: 'false' })).toBe(false);
    expect(isNetlifyFunctionRuntime({ SITE_ID: '   ' })).toBe(false);
  });
});

describe('article generation background dispatch configuration', () => {
  const secret = 'configured-secret-16+';
  const endpoint = 'https://blogpilotai.netlify.app/.netlify/functions/ai-generation-background';

  it('requires CRON_SECRET and a resolvable background worker endpoint', () => {
    expect(isArticleGenerationWorkerDispatchConfigured({})).toBe(false);
    expect(isArticleGenerationWorkerDispatchConfigured({ CRON_SECRET: 'too-short', NETLIFY: 'true' })).toBe(false);
    expect(isArticleGenerationWorkerDispatchConfigured({ CRON_SECRET: secret })).toBe(false);
    expect(isArticleGenerationWorkerDispatchConfigured({ CRON_SECRET: secret, NETLIFY: 'true' })).toBe(true);
    expect(isArticleGenerationWorkerDispatchConfigured({ CRON_SECRET: secret, ARTICLE_WORKER_URL: endpoint })).toBe(true);
  });

  it('resolves the same-origin background function inside Netlify', () => {
    expect(getArticleGenerationWorkerEndpoint('https://blogpilotai.netlify.app/api/generate', {
      NETLIFY: 'true',
      CRON_SECRET: secret,
    })).toBe(endpoint);
  });

  it('uses the explicit Netlify endpoint when running on Cloudflare', () => {
    expect(getArticleGenerationWorkerEndpoint('https://blogpilot.example/api/generate', {
      ARTICLE_WORKER_URL: endpoint,
      CRON_SECRET: secret,
    })).toBe(endpoint);
  });

  it('rejects insecure, unrelated, credential-bearing, or query-string endpoints', () => {
    for (const invalidUrl of [
      'http://blogpilotai.netlify.app/.netlify/functions/ai-generation-background',
      'https://blogpilotai.netlify.app/.netlify/functions/other',
      'https://user:password@blogpilotai.netlify.app/.netlify/functions/ai-generation-background',
      endpoint + '?redirect=1',
    ]) {
      expect(isArticleGenerationWorkerDispatchConfigured({
        CRON_SECRET: secret,
        ARTICLE_WORKER_URL: invalidUrl,
      })).toBe(false);
    }
  });

  it('requires background dispatch in production but not local development', () => {
    expect(requiresBackgroundArticleGeneration({ NODE_ENV: 'production' })).toBe(true);
    expect(requiresBackgroundArticleGeneration({ NODE_ENV: 'development' })).toBe(false);
    expect(requiresBackgroundArticleGeneration({ NETLIFY: 'true' })).toBe(true);
  });
});


describe('Netlify article generation worker proxy access', () => {
  it('lets only the exact background worker path reach its CRON_SECRET guard', async () => {
    const request = new NextRequest(
      'https://blogpilot.example/.netlify/functions/ai-generation-background',
      { method: 'POST' },
    );

    const response = await proxy(request);

    expect(response.headers.get('x-middleware-next')).toBe('1');
  });

  it('keeps unrelated Netlify function paths behind the browser session gate', async () => {
    const request = new NextRequest(
      'https://blogpilot.example/.netlify/functions/unrelated-worker',
      { method: 'POST' },
    );

    const response = await proxy(request);

    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toContain('/login?redirect=%2F.netlify%2Ffunctions%2Funrelated-worker');
  });
});
