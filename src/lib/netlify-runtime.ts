/**
 * Netlify's NETLIFY flag is a build-time variable. SITE_ID is also exposed
 * inside deployed Functions, so prefer it when detecting the runtime.
 */
type NetlifyRuntimeEnv = {
  [key: string]: string | undefined;
  NETLIFY?: string;
  SITE_ID?: string;
};

export function isNetlifyFunctionRuntime(
  env: NetlifyRuntimeEnv = process.env,
): boolean {
  return env.NETLIFY === 'true' || Boolean(env.SITE_ID?.trim());
}

/**
 * Article generation in Netlify is dispatched to a background function that
 * authenticates with CRON_SECRET. Check this before reserving a user credit.
 */
export function isArticleGenerationWorkerDispatchConfigured(
  env: NetlifyRuntimeEnv = process.env,
): boolean {
  return (env.CRON_SECRET?.trim().length ?? 0) >= 16;
}
