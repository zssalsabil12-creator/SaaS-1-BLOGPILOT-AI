/**
 * URL normalization + matching helpers used across the Index Status free tool
 * to decide whether a live SERP result corresponds to the probed URL.
 *
 * Matching is deliberately tolerant of the differences search engines
 * introduce in result links: optional protocol, optional "www.", trailing
 * slashes, and (for matching) query strings.
 */

/** Strip protocol and optional "www." and any trailing slashes. */
export function normalizeUrl(u: string): string {
  return u
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/+$/, '');
}

/** Strip protocol and trailing slashes, but keep "www." (for quoted queries). */
export function stripProtocol(u: string): string {
  return u.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

/**
 * True when a result link is equivalent to the normalized target URL.
 * Compares protocol/www/slash-insensitively after dropping each URL's query
 * string, so "https://example.com/blog/?utm=x" matches "example.com/blog".
 */
export function linkMatches(link: string, targetNorm: string): boolean {
  if (!link) return false;
  const linkNorm = normalizeUrl(link).split('?')[0].replace(/\/+$/, '');
  const tgt = targetNorm.split('?')[0].replace(/\/+$/, '');
  return linkNorm === tgt;
}