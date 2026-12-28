import { getIndexNowKey, isValidIndexNowKey } from '@/lib/indexnow';
import { isArticleGenerationWorkerDispatchConfigured } from '@/lib/netlify-runtime';

export type ServerIntegrationCategory = 'search' | 'payments' | 'data' | 'publishing' | 'application';

export interface ServerIntegrationReadiness {
  id: string;
  category: ServerIntegrationCategory;
  name: string;
  connected: boolean;
  detail: string;
  lastSyncAt: null;
  lastError: null;
  setupLocation: 'server';
}

type Environment = Record<string, string | undefined>;

function present(env: Environment, name: string): boolean {
  return Boolean(env[name]?.trim());
}

export function isSerperConfigured(env: Environment = process.env): boolean {
  // Keyword Suggestions calls Serper directly; SERPAPI_API_KEY is not an alias.
  return present(env, 'SERPER_API_KEY');
}

function providerIsEnabled(env: Environment, provider: string, configured: boolean): boolean {
  if (!configured) return false;
  const override = env[`AI_${provider.toUpperCase()}_ENABLED`];
  if (override == null || override.trim() === '') return true;
  return ['1', 'true', 'yes', 'on'].includes(override.trim().toLowerCase());
}

function normalizedOrigin(value: string | undefined): string | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.pathname !== '/' || url.search || url.hash || url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}

function missingNames(env: Environment, names: string[]): string[] {
  return names.filter((name) => !present(env, name));
}

function readiness(
  id: string,
  category: ServerIntegrationCategory,
  name: string,
  required: string[],
  env: Environment,
  readyDetail: string,
  missingDetail?: (missing: string[]) => string,
): ServerIntegrationReadiness {
  const missing = missingNames(env, required);
  return {
    id,
    category,
    name,
    connected: missing.length === 0,
    detail: missing.length === 0
      ? readyDetail
      : (missingDetail?.(missing) ?? `Missing server settings: ${missing.join(', ')}`),
    lastSyncAt: null,
    lastError: null,
    setupLocation: 'server',
  };
}

/**
 * Presence-only launch checks for server-side integrations.
 * Never return secret values or claim a provider has been live-tested.
 */
export function getServerIntegrationReadiness(
  env: Environment = process.env,
): ServerIntegrationReadiness[] {
  const aiProviders = [
    providerIsEnabled(
      env,
      'cloudflare',
      present(env, 'AI_CLOUDFLARE_WORKER_URL') && present(env, 'AI_CLOUDFLARE_WORKER_TOKEN'),
    ) ? 'Cloudflare Worker' : null,
    providerIsEnabled(env, 'groq', present(env, 'GROQ_API_KEY')) ? 'Groq' : null,
    providerIsEnabled(env, 'openrouter', present(env, 'OPENROUTER_API_KEY')) ? 'OpenRouter' : null,
    providerIsEnabled(
      env,
      'gemini',
      present(env, 'GEMINI_API_KEY') || present(env, 'GOOGLE_GENERATIVE_API_KEY'),
    ) ? 'Gemini' : null,
  ].filter((provider): provider is string => provider !== null);

  const polarProducts = [
    'POLAR_PRODUCT_ID_STARTER',
    'POLAR_PRODUCT_ID_PRO',
    'POLAR_PRODUCT_ID_AGENCY',
  ];
  const polarRequired = [
    'POLAR_ACCESS_TOKEN',
    'POLAR_WEBHOOK_SECRET',
    ...polarProducts,
  ];
  const polarMode = env.POLAR_ENV?.trim().toLowerCase() || 'production';
  const polarModeValid = polarMode === 'production' || polarMode === 'sandbox';
  const polarMissing = missingNames(env, polarRequired);
  const indexNowKey = getIndexNowKey(env);
  const usesBuiltInIndexNowKey = !env.INDEXNOW_KEY?.trim();

  return [
    {
      id: 'polar-checkout',
      category: 'payments',
      name: 'Polar checkout & webhooks',
      connected: polarModeValid && polarMissing.length === 0,
      detail: !polarModeValid
        ? 'POLAR_ENV must be either production or sandbox.'
        : polarMissing.length > 0
          ? `Missing server settings: ${polarMissing.join(', ')}`
          : `Access token, webhook secret, and all three plan product IDs are present (${polarMode} mode). Live checkout and webhook delivery still need an end-to-end test.`,
      lastSyncAt: null,
      lastError: null,
      setupLocation: 'server',
    },
    {
      id: 'canonical-origin',
      category: 'search',
      name: 'Canonical host alignment',
      connected: Boolean(normalizedOrigin(env.APP_URL)) &&
        normalizedOrigin(env.APP_URL) === normalizedOrigin(env.NEXT_PUBLIC_SITE_URL),
      detail: !normalizedOrigin(env.APP_URL) || !normalizedOrigin(env.NEXT_PUBLIC_SITE_URL)
        ? 'Set both APP_URL and NEXT_PUBLIC_SITE_URL to the same public HTTPS origin before production launch.'
        : normalizedOrigin(env.APP_URL) !== normalizedOrigin(env.NEXT_PUBLIC_SITE_URL)
          ? 'APP_URL and NEXT_PUBLIC_SITE_URL point to different origins. Align them so OAuth redirects, canonical URLs, robots.txt, sitemap.xml, and JSON-LD use the same host.'
          : 'APP_URL and NEXT_PUBLIC_SITE_URL use the same canonical origin.',
      lastSyncAt: null,
      lastError: null,
      setupLocation: 'server',
    },
    {
      id: 'indexnow',
      category: 'search',
      name: 'IndexNow URL notifications',
      connected: isValidIndexNowKey(indexNowKey) && (env.CRON_SECRET?.trim().length ?? 0) >= 16,
      detail: !isValidIndexNowKey(indexNowKey)
        ? 'INDEXNOW_KEY is missing or invalid. Use an 8–128 character key containing only letters, numbers, and hyphens.'
        : (env.CRON_SECRET?.trim().length ?? 0) < 16
          ? 'INDEXNOW_KEY is valid, but CRON_SECRET (at least 16 characters) is required to submit URLs securely.'
          : usesBuiltInIndexNowKey
            ? 'Built-in public verification key is active; no Netlify variable is required. You can set INDEXNOW_KEY to rotate it. Verify /indexnow-key.txt before submitting URLs.'
            : 'IndexNow key and server-to-server authorization are configured. Verify the public /indexnow-key.txt file and submit changed URLs; notifications do not guarantee indexing.',
      lastSyncAt: null,
      lastError: null,
      setupLocation: 'server',
    },
    readiness(
      'google-oauth',
      'search',
      'Google OAuth configuration',
      ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'APP_URL'],
      env,
      'OAuth credentials and APP_URL are present. Register both Google Cloud callback paths: /api/auth/google/callback for sign-in and /api/google/auth/callback for Search Console/Blogger.',
      (missing) => `Missing server settings: ${missing.join(', ')}. Register /api/auth/google/callback (sign-in) and /api/google/auth/callback (Search Console/Blogger) in Google Cloud.`,
    ),
    {
      id: 'ai-providers',
      category: 'data',
      name: 'AI generation providers',
      connected: aiProviders.length > 0,
      detail: aiProviders.length > 0
        ? `${aiProviders.join(', ')} configured. Provider availability and quotas still need a live health check.`
        : 'No AI provider is configured. Add a Cloudflare Worker URL + token, or a supported provider API key.',
      lastSyncAt: null,
      lastError: null,
      setupLocation: 'server',
    },
    {
      id: 'article-worker',
      category: 'publishing',
      name: 'Background article generation',
      connected: isArticleGenerationWorkerDispatchConfigured(env),
      detail: isArticleGenerationWorkerDispatchConfigured(env)
        ? 'Authenticated Netlify background worker endpoint is configured. Run one real article job to verify dispatch and completion.'
        : !present(env, 'CRON_SECRET')
          ? 'CRON_SECRET is missing.'
          : (env.CRON_SECRET?.trim().length ?? 0) < 16
            ? 'CRON_SECRET must contain at least 16 characters.'
            : 'This non-Netlify production host needs ARTICLE_WORKER_URL set to the HTTPS Netlify background function endpoint.',
      lastSyncAt: null,
      lastError: null,
      setupLocation: 'server',
    },
    {
      id: 'pagespeed-key',
      category: 'data',
      name: 'Google PageSpeed Insights',
      connected: present(env, 'PAGESPEED_API_KEY') || present(env, 'GOOGLE_PAGESPEED_API_KEY'),
      detail: present(env, 'PAGESPEED_API_KEY')
        ? 'API key is present. Google quota and live response still need verification.'
        : present(env, 'GOOGLE_PAGESPEED_API_KEY')
          ? 'Legacy Google PageSpeed key is present and supported; quota and live response still need verification.'
          : 'Missing PAGESPEED_API_KEY (or the supported legacy alias GOOGLE_PAGESPEED_API_KEY).',
      lastSyncAt: null,
      lastError: null,
      setupLocation: 'server',
    },
  ];
}


type HealthCheckPayload = {
  ok?: unknown;
  data?: {
    status?: unknown;
    checks?: Record<string, unknown>;
  };
};

const CORE_HEALTH_LABELS: Record<string, string> = {
  databaseProvider: 'Database configuration',
  database: 'Database connection',
  databaseSchema: 'Database schema',
  articleGenerationQueue: 'Article-generation queue and database permissions',
  articleWorkerSecret: 'Article background worker authentication',
  auth: 'Session authentication',
  encryption: 'Credential encryption',
  ai: 'AI generation',
};

/**
 * Convert the existing /api/health response into one safe Integrations row.
 * The health endpoint itself only emits presence/reachability details, never
 * secrets. This mapper also treats malformed or unreachable health responses
 * as Attention rather than accidentally reporting a green state.
 */
export function mapCoreHealthToIntegration(
  payload: unknown,
  httpOk: boolean,
): ServerIntegrationReadiness {
  const root = payload && typeof payload === 'object'
    ? payload as HealthCheckPayload
    : null;
  const rawChecks = root?.data?.checks;
  const checks = rawChecks && typeof rawChecks === 'object'
    ? Object.entries(rawChecks).filter((entry): entry is [string, { ok?: unknown; detail?: unknown }] =>
        Boolean(entry[1]) && typeof entry[1] === 'object')
    : [];
  const failures = checks
    .filter(([, check]) => check.ok !== true)
    .map(([key, check]) => {
      const label = CORE_HEALTH_LABELS[key] ?? key;
      const detail = typeof check.detail === 'string' && check.detail.trim()
        ? check.detail.trim()
        : 'not ready';
      return `${label}: ${detail}`;
    });
  const ready = httpOk && root?.ok === true && checks.length > 0 && failures.length === 0;

  return {
    id: 'application-core',
    category: 'application',
    name: 'Core application readiness',
    connected: ready,
    detail: ready
      ? 'Database, application schema, article-generation queue, worker authentication, session authentication, credential encryption, and AI generation are ready.'
      : failures.length > 0
        ? failures.join(' · ')
        : 'The production readiness endpoint could not confirm that all core application services are ready. Check /api/health and the Netlify environment.',
    lastSyncAt: null,
    lastError: null,
    setupLocation: 'server',
  };
}
