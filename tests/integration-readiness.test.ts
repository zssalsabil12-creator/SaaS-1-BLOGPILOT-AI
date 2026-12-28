import { describe, expect, it } from 'vitest';
import { getServerIntegrationReadiness, isSerperConfigured, mapCoreHealthToIntegration } from '@/lib/integrations/environment-readiness';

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
  NEXT_PUBLIC_SITE_URL: 'https://blogpilotai.netlify.app',
  AI_CLOUDFLARE_WORKER_URL: 'https://worker.example.workers.dev',
  AI_CLOUDFLARE_WORKER_TOKEN: 'redacted-worker-token',
  CRON_SECRET: 'redacted-cron-secret',
  NETLIFY: 'true',
  INDEXNOW_KEY: 'a1b2c3d4-ef567890',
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
    expect(rows.find((row) => row.id === 'indexnow')?.connected).toBe(true);
  });


  it('flags mismatched canonical origins and accepts matching HTTPS origins', () => {
    const good = getServerIntegrationReadiness(completeEnvironment)
      .find((row) => row.id === 'canonical-origin');
    expect(good?.connected).toBe(true);

    const mismatch = getServerIntegrationReadiness({
      ...completeEnvironment,
      NEXT_PUBLIC_SITE_URL: 'https://other.example',
    }).find((row) => row.id === 'canonical-origin');
    expect(mismatch?.connected).toBe(false);
    expect(mismatch?.detail).toContain('different origins');

    const missing = getServerIntegrationReadiness({
      ...completeEnvironment,
      NEXT_PUBLIC_SITE_URL: '',
    }).find((row) => row.id === 'canonical-origin');
    expect(missing?.connected).toBe(false);
    expect(missing?.detail).toContain('Set both APP_URL and NEXT_PUBLIC_SITE_URL');
  });

  it('rejects an invalid Polar environment instead of marking billing ready', () => {
    const polar = getServerIntegrationReadiness({
      ...completeEnvironment,
      POLAR_ENV: 'staging',
    }).find((row) => row.id === 'polar-checkout');
    expect(polar?.connected).toBe(false);
    expect(polar?.detail).toContain('POLAR_ENV must be either production or sandbox');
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

  it('respects explicit AI provider disable flags', () => {
    const rows = getServerIntegrationReadiness({
      ...completeEnvironment,
      AI_CLOUDFLARE_ENABLED: 'false',
      GROQ_API_KEY: 'groq-key',
      AI_GROQ_ENABLED: '0',
    });
    expect(rows.find((row) => row.id === 'ai-providers')?.connected).toBe(false);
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

  it('requires a 16-character CRON_SECRET before marking article dispatch ready', () => {
    const short = getServerIntegrationReadiness({ ...completeEnvironment, CRON_SECRET: 'short' })
      .find((row) => row.id === 'article-worker');
    expect(short?.connected).toBe(false);
    expect(short?.detail).toContain('at least 16 characters');
  });

  it('requires an explicit Netlify background URL on non-Netlify production hosts', () => {
    const cloudflareWithoutUrl = getServerIntegrationReadiness({
      ...completeEnvironment,
      NETLIFY: 'false',
      CRON_SECRET: 'redacted-cron-secret',
      ARTICLE_WORKER_URL: '',
    }).find((row) => row.id === 'article-worker');
    expect(cloudflareWithoutUrl?.connected).toBe(false);

    const cloudflareWithUrl = getServerIntegrationReadiness({
      ...completeEnvironment,
      NETLIFY: 'false',
      ARTICLE_WORKER_URL: 'https://blogpilotai.netlify.app/.netlify/functions/ai-generation-background',
    }).find((row) => row.id === 'article-worker');
    expect(cloudflareWithUrl?.connected).toBe(true);
  });


  it('flags background article dispatch when CRON_SECRET is absent', () => {
    const env = { ...completeEnvironment };
    delete (env as Record<string, string | undefined>).CRON_SECRET;
    const worker = getServerIntegrationReadiness(env).find((row) => row.id === 'article-worker');
    expect(worker?.connected).toBe(false);
    expect(worker?.detail).toContain('CRON_SECRET is missing');
  });
  it('marks IndexNow ready with the built-in public key when no override is present', () => {
    const indexNow = getServerIntegrationReadiness({
      ...completeEnvironment,
      INDEXNOW_KEY: '',
    }).find((row) => row.id === 'indexnow');
    expect(indexNow?.connected).toBe(true);
    expect(indexNow?.detail).toContain('Built-in public verification key is active');
  });

  it('marks IndexNow not ready for an invalid override or missing cron authorization', () => {
    const missingKey = getServerIntegrationReadiness({
      ...completeEnvironment,
      INDEXNOW_KEY: 'invalid_key',
    }).find((row) => row.id === 'indexnow');
    expect(missingKey?.connected).toBe(false);
    expect(missingKey?.detail).toContain('INDEXNOW_KEY');

    const missingCron = getServerIntegrationReadiness({
      ...completeEnvironment,
      CRON_SECRET: 'short',
    }).find((row) => row.id === 'indexnow');
    expect(missingCron?.connected).toBe(false);
    expect(missingCron?.detail).toContain('CRON_SECRET');
  });

});

describe('core application health mapping', () => {
  it('reports all required services ready only when the health endpoint confirms success', () => {
    const row = mapCoreHealthToIntegration({
      ok: true,
      data: {
        status: 'ready',
        checks: {
          databaseProvider: { ok: true, detail: 'PostgreSQL configured' },
          database: { ok: true, detail: 'reachable' },
          databaseSchema: { ok: true, detail: 'application tables are ready' },
          articleGenerationQueue: { ok: true, detail: 'article-generation queue is reachable by the application runtime' },
          articleWorkerSecret: { ok: true, detail: 'background worker authentication secret configured' },
          auth: { ok: true, detail: 'session signing secret configured' },
          encryption: { ok: true, detail: 'credential encryption key configured' },
          ai: { ok: true, detail: 'configured providers: cloudflare, groq' },
          pageSpeed: { ok: true, detail: 'API key configured' },
          cron: { ok: true, detail: 'scheduled jobs authenticated' },
        },
      },
    }, true);
    expect(row.connected).toBe(true);
    expect(row.category).toBe('application');
    expect(row.detail).toContain('application schema');
  });

  it('surfaces database, schema, auth and encryption failures without leaking secrets', () => {
    const row = mapCoreHealthToIntegration({
      ok: false,
      data: {
        status: 'degraded',
        checks: {
          databaseProvider: { ok: true, detail: 'PostgreSQL configured' },
          database: { ok: false, detail: 'unreachable — check DATABASE_URL and database access' },
          databaseSchema: { ok: false, detail: 'database is reachable but the application schema is missing or outdated — run npm run db:migrate:deploy' },
          articleGenerationQueue: { ok: false, detail: 'article-generation queue is unavailable to the application runtime — verify AiGenerationJob grants and RLS policy' },
          articleWorkerSecret: { ok: false, detail: 'CRON_SECRET is missing or shorter than 16 characters; background article generation cannot be authenticated' },
          auth: { ok: false, detail: 'AUTH_SECRET is missing' },
          encryption: { ok: false, detail: 'ENCRYPTION_KEY must be base64 that decodes to exactly 32 bytes' },
          ai: { ok: true, detail: 'configured providers: groq' },
        },
      },
    }, false);
    expect(row.connected).toBe(false);
    expect(row.detail).toContain('DATABASE_URL');
    expect(row.detail).toContain('db:migrate:deploy');
    expect(row.detail).toContain('Article-generation queue and database permissions');
    expect(row.detail).toContain('Article background worker authentication');
    expect(row.detail).toContain('AUTH_SECRET');
    expect(row.detail).toContain('ENCRYPTION_KEY');
    expect(row.detail).not.toContain('secret-value');
  });

  it('fails closed for an unreachable or malformed health response', () => {
    expect(mapCoreHealthToIntegration(null, false).connected).toBe(false);
    expect(mapCoreHealthToIntegration({ ok: true, data: { checks: {} } }, true).connected).toBe(false);
  });
});
