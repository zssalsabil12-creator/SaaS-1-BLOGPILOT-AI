export type ServerIntegrationCategory = 'search' | 'payments' | 'data' | 'publishing';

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
    present(env, 'AI_CLOUDFLARE_WORKER_URL') && present(env, 'AI_CLOUDFLARE_WORKER_TOKEN')
      ? 'Cloudflare Worker'
      : null,
    present(env, 'GROQ_API_KEY') ? 'Groq' : null,
    present(env, 'OPENROUTER_API_KEY') ? 'OpenRouter' : null,
    present(env, 'GEMINI_API_KEY') || present(env, 'GOOGLE_GENERATIVE_API_KEY')
      ? 'Gemini'
      : null,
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

  return [
    readiness(
      'polar-checkout',
      'payments',
      'Polar checkout & webhooks',
      polarRequired,
      env,
      `Access token, webhook secret, and all three plan product IDs are present (${(env.POLAR_ENV || 'production').trim() || 'production'} mode). Live checkout and webhook delivery still need an end-to-end test.`,
    ),
    readiness(
      'google-oauth',
      'search',
      'Google OAuth configuration',
      ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'APP_URL'],
      env,
      'OAuth credentials and APP_URL are present. Confirm both callback URLs in Google Cloud and test sign-in / Search Console authorization.',
      (missing) => `Missing server settings: ${missing.join(', ')}. Both callback URLs must also be registered in Google Cloud.`,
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
    readiness(
      'article-worker',
      'publishing',
      'Background article generation',
      ['CRON_SECRET'],
      env,
      'CRON_SECRET is present. The Netlify background function is in the repository; run one real article job to verify dispatch and completion.',
      () => 'CRON_SECRET is missing. Article jobs may be queued but the Netlify background worker cannot authenticate and start them.',
    ),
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
