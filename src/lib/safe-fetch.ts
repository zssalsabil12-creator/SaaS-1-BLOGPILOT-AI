import { validateFetchUrl } from './url-validator';

const DEFAULT_MAX_REDIRECTS = 5;

export type SafeFetchInit = RequestInit & {
  maxRedirects?: number;
};

/**
 * Fetch an external URL while validating every redirect destination.
 * Automatic redirects are disabled so a public URL cannot pivot into an
 * internal or cloud-metadata address after the initial SSRF check.
 */
export async function safeFetch(
  input: string | URL,
  init: SafeFetchInit = {},
): Promise<Response> {
  const { maxRedirects = DEFAULT_MAX_REDIRECTS, redirect: _redirect, ...requestInit } = init;
  let currentUrl = typeof input === 'string' ? input : input.href;

  for (let redirectCount = 0; ; redirectCount += 1) {
    const urlCheck = await validateFetchUrl(currentUrl);
    if (!urlCheck.ok) {
      throw new Error(`Blocked unsafe fetch URL: ${urlCheck.error}`);
    }

    const response = await fetch(currentUrl, {
      ...requestInit,
      redirect: 'manual',
    });
    const location = response.headers.get('location');
    if (!location || response.status < 300 || response.status >= 400) {
      return response;
    }
    if (redirectCount >= maxRedirects) {
      throw new Error('Too many redirects');
    }

    currentUrl = new URL(location, currentUrl).href;
  }
}
