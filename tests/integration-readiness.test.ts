import { describe, expect, it } from 'vitest';
import { getServerIntegrationReadiness, isSerperConfigured } from '@/lib/integrations/environment-readiness';

const completeEnvironment = {
  POLAR_ACCESS_TOKEN: 'redacted-token',
  POLAR_WEBHOOK_SECRET: 'redacted-webhook',
  POLAR_PRODUCT_ID_STARTER: 'starter-id',
  POLAR_PRODUCT_ID_PRO: 'pro-id',
  POLAR_PRODUCT_ID_AGENCY: 'agency-id',
  POLAR_ENV: 'production',
  GOOGLE_CLIENT_ID: 'client-id',
  GOOGLE_CLIENT_SECRET: 'redacted-client-secret',
  APP_URL: 'https://blogpilotai.netlify.app',
  AI_CLOUDFLARE_WORKER_URL: 'https://worker.example.workers.dev',
  AI_CLOUDFLARE_WORKER_TOKEN: 'redacted-worker-token',
  CRON_SECRET: 'redacted-cron-secret',
  PAGESPEED_API_KEY: 'redacted-pagespeed-key',
};

describe('server integration readiness', () => {
  it('requires SERPER_API_KEY for keyword ideas, not the unused SERPAPI alias', () => {
    expect(isSerperConfigured({ SERPER_API_KEY: 'serper-key' })).toBe(true);
    expect(isSerperConfigured({ SERPAPI_API_KEY: 'serpapi-key' })).toBe(false);
    expect(isSerperConfigured({ SERP_API_KEY: 'legacy-generic-key' })).toBe(false);
    expect(isSerperConfigured({ SERPER_API_KEY: '   ' })).toBe(false);
  });

  it('reports configured services without returning any credential values', () => {
    const rows = getServerIntegrationReadiness(completeEnvironment);
    expect(rows.every((row) => row.connected)).toBe(true);
    expect(JSON.stringify(rows)).not.toContain('redacted-');
    expect(rows.find((row) => row.id === 'polar-checkout')?.detail).toContain('all three plan product IDs');
    expect(rows.find((row) => row.id === 'article-worker')?.detail).toContain('run one real article job');
  });

  it('identifies missing Polar product mappings individually', () => {
    const env = { ...completeEnvironment };
    delete (env as Record<string, string | undefined>).POLAR_PRODUCT_ID_AGENCY;
    const polar = getServerIntegrationReadiness(env).find((row) => row.id === 'polar-checkout');
    expect(polar?.connected).toBe(false);
    expect(polar?.detail).toContain('POLAR_PRODUCT_ID_AGENCY');
  });

  it('accepts the legacy PageSpeed key alias without treating an empty key as configured', () => {
    const rows = getServerIntegrationReadiness({
      ...completeEnvironment,
      PAGESPEED_API_KEY: '',
      GOOGLE_PAGESPEED_API_KEY: 'legacy-key',
    });
    const psi = rows.find((row) => row.id === 'pagespeed-key');
    expect(psi?.connected).toBe(true);
    expect(psi?.detail).toContain('Legacy Google PageSpeed key');
  });

  it('does not call Google OAuth ready when either credential or APP_URL is missing', () => {
    const env = { ...completeEnvironment };
    delete (env as Record<string, string | undefined>).GOOGLE_CLIENT_SECRET;
    const google = getServerIntegrationReadiness(env).find((row) => row.id === 'google-oauth');
    expect(google?.connected).toBe(false);
    expect(google?.detail).toContain('GOOGLE_CLIENT_SECRET');
  });

  it('accepts Gemini legacy key names and marks AI unavailable when no provider exists', () => {
    const rows = getServerIntegrationReadiness({
      ...completeEnvironment,
      AI_CLOUDFLARE_WORKER_URL: '',
      AI_CLOUDFLARE_WORKER_TOKEN: '',
      GROQ_API_KEY: '',
      OPENROUTER_API_KEY: '',
      GEMINI_API_KEY: '',
      GOOGLE_GENERATIVE_API_KEY: 'legacy-gemini-key',
    });
    expect(rows.find((row) => row.id === 'ai-providers')?.connected).toBe(true);

    const noAi = getServerIntegrationReadiness({});
    expect(noAi.find((row) => row.id === 'ai-providers')?.connected).toBe(false);
  });

  it('flags background article dispatch when CRON_SECRET is absent', () => {
    const env = { ...completeEnvironment };
    delete (env as Record<string, string | undefined>).CRON_SECRET;
    const worker = getServerIntegrationReadiness(env).find((row) => row.id === 'article-worker');
    expect(worker?.connected).toBe(false);
    expect(worker?.detail).toContain('CRON_SECRET is missing');
  });
});
