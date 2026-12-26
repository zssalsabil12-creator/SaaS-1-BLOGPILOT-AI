const INDEXNOW_KEY_PATTERN = /^[A-Za-z0-9-]{8,128}$/;

// Public IndexNow ownership token. It is intentionally served at
// /indexnow-key.txt; it is not an authentication secret.
export const DEFAULT_INDEXNOW_KEY = '2e153b1186398e90aa619f7f88555188';

type IndexNowEnvironment = Record<string, string | undefined>;

/** Use the Netlify override when present, otherwise use the built-in public key. */
export function getIndexNowKey(env: IndexNowEnvironment = process.env): string {
  return env.INDEXNOW_KEY?.trim() || DEFAULT_INDEXNOW_KEY;
}

const PRIVATE_PATH_PREFIXES = [
  '/api',
  '/dashboard',
  '/admin',
  '/login',
  '/signup',
  '/invite',
  '/indexnow-key.txt',
];

export function isValidIndexNowKey(value: string | undefined): value is string {
  return typeof value === 'string' && INDEXNOW_KEY_PATTERN.test(value.trim());
}

export interface IndexNowUrlFilterResult {
  urls: string[];
  rejected: number;
}

/**
 * Keep IndexNow submissions on the one configured HTTPS origin and away from
 * private/auth/API routes. Query-string and fragment URLs are rejected because
 * they are not canonical page URLs.
 */
export function filterIndexNowUrls(
  input: readonly string[],
  siteUrl: string,
): IndexNowUrlFilterResult {
  const origin = new URL(siteUrl).origin;
  const accepted = new Set<string>();
  let rejected = 0;

  for (const raw of input) {
    try {
      const url = new URL(raw);
      const privatePath = PRIVATE_PATH_PREFIXES.some(
        (prefix) => url.pathname === prefix || url.pathname.startsWith(prefix + '/'),
      );

      if (
        url.protocol !== 'https:' ||
        url.origin !== origin ||
        url.username ||
        url.password ||
        url.search ||
        url.hash ||
        privatePath
      ) {
        rejected += 1;
        continue;
      }

      accepted.add(url.href);
    } catch {
      rejected += 1;
    }
  }

  return { urls: [...accepted], rejected };
}
