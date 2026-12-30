/**
 * Netlify's NETLIFY flag is a build-time variable. SITE_ID is also exposed
 * inside deployed Functions, so prefer it when detecting the runtime.
 */
type NetlifyRuntimeEnv = {
  [key: string]: string | undefined;
  NETLIFY?: string;
  SITE_ID?: string;
  NODE_ENV?: string;
  CRON_SECRET?: string;
  ARTICLE_WORKER_URL?: string;
};

export const ARTICLE_GENERATION_WORKER_PATH = '/.netlify/functions/ai-generation-background';

export function isNetlifyFunctionRuntime(env: NetlifyRuntimeEnv = process.env): boolean {
  return env.NETLIFY === 'true' || Boolean(env.SITE_ID?.trim());
}

/**
 * Netlify resolves its same-origin Background Function. Other production hosts
 * must set ARTICLE_WORKER_URL to the exact HTTPS function endpoint.
 */
export function getArticleGenerationWorkerEndpoint(
  requestUrl: string,
  env: NetlifyRuntimeEnv = process.env,
): string | null {
  const configured = env.ARTICLE_WORKER_URL?.trim();
  if (configured) {
    try {
      const endpoint = new URL(configured);
      if (
        endpoint.protocol !== 'https:' ||
        endpoint.username ||
        endpoint.password ||
        endpoint.pathname !== ARTICLE_GENERATION_WORKER_PATH ||
        endpoint.search ||
        endpoint.hash
      ) return null;
      return endpoint.toString();
    } catch {
      return null;
    }
  }

  if (!isNetlifyFunctionRuntime(env)) return null;
  try {
    return new URL(ARTICLE_GENERATION_WORKER_PATH, requestUrl).toString();
  } catch {
    return null;
  }
}

/** Production article generation must use the durable background worker. */
export function requiresBackgroundArticleGeneration(env: NetlifyRuntimeEnv = process.env): boolean {
  return env.NODE_ENV === 'production' || isNetlifyFunctionRuntime(env);
}

/** Check the URL and shared secret before reserving a user credit. */
export function isArticleGenerationWorkerDispatchConfigured(
  env: NetlifyRuntimeEnv = process.env,
): boolean {
  if ((env.CRON_SECRET?.trim().length ?? 0) < 16) return false;
  return Boolean(getArticleGenerationWorkerEndpoint('https://blogpilot-runtime.invalid/', env));
}
