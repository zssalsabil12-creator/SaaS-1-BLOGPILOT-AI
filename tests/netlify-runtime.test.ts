import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import proxy from '@/proxy';
import { isArticleGenerationWorkerDispatchConfigured, isNetlifyFunctionRuntime } from '@/lib/netlify-runtime';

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
  it('requires a CRON_SECRET of at least 16 non-whitespace characters', () => {
    expect(isArticleGenerationWorkerDispatchConfigured({})).toBe(false);
    expect(isArticleGenerationWorkerDispatchConfigured({ CRON_SECRET: '' })).toBe(false);
    expect(isArticleGenerationWorkerDispatchConfigured({ CRON_SECRET: '   ' })).toBe(false);
    expect(isArticleGenerationWorkerDispatchConfigured({ CRON_SECRET: 'too-short' })).toBe(false);
    expect(isArticleGenerationWorkerDispatchConfigured({ CRON_SECRET: 'configured-secret-16+' })).toBe(true);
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
