import { describe, expect, it } from 'vitest';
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
