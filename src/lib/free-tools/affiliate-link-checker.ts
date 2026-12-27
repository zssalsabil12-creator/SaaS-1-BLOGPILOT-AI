export const MAX_AFFILIATE_LINKS = 6;
const MAX_URL_LENGTH = 2_048;
const AFFILIATE_TRACKING_PARAMETERS = new Set([
  'aff', 'aff_id', 'affiliate', 'affiliate_id', 'aff_sub', 'aff_sub2',
  'ascsubtag', 'clickid', 'clickref', 'irclickid', 'partner', 'partner_id',
  'ref', 'refid', 'subid', 'sub_id', 'tag',
]);

export interface ParsedAffiliateLinks {
  urls: string[];
  invalid: string[];
  overflow: number;
}

/**
 * Parses a user-supplied list of affiliate URLs. It accepts one URL per line
 * and common copied-link formats, but deliberately rejects credentials and
 * non-web protocols.
 */
export function parseAffiliateLinkInput(raw: string): ParsedAffiliateLinks {
  const urls: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();
  const lines = raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

  for (const originalLine of lines) {
    const line = originalLine.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim();
    const hrefMatch = line.match(/\bhref\s*=\s*["']([^"']+)["']/i);
    const candidate = (hrefMatch?.[1] ?? line).replace(/^<|>$/g, '').replace(/&amp;/gi, '&').trim();
    let parsed: URL;

    try {
      const hasWebScheme = /^https?:\/\//i.test(candidate);
      const explicitScheme = candidate.match(/^([a-z][a-z\d+.-]*):/i)?.[1]?.toLowerCase();
      const looksLikeHostWithPort = /^[a-z0-9.-]+:\d+(?:[/?#]|$)/i.test(candidate);
      if (explicitScheme && !hasWebScheme && !looksLikeHostWithPort) {
        throw new Error('Unsupported protocol');
      }
      parsed = new URL(hasWebScheme ? candidate : `https://${candidate}`);
    } catch {
      invalid.push(originalLine);
      continue;
    }

    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.href.length > MAX_URL_LENGTH) {
      invalid.push(originalLine);
      continue;
    }

    parsed.hash = '';
    const normalized = parsed.href;
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    urls.push(normalized);
  }

  const overflow = Math.max(0, urls.length - MAX_AFFILIATE_LINKS);
  return { urls: urls.slice(0, MAX_AFFILIATE_LINKS), invalid, overflow };
}

/** Detects common affiliate-style query keys without claiming attribution works. */
export function hasCommonAffiliateTrackingParameter(urls: string[]): boolean {
  return urls.some((value) => {
    try {
      const url = new URL(value);
      return Array.from(url.searchParams.keys()).some((key) =>
        AFFILIATE_TRACKING_PARAMETERS.has(key.toLowerCase().replace(/[.-]/g, '_')),
      );
    } catch {
      return false;
    }
  });
}

export interface AffiliateLinkSignals {
  originalUsesHttps: boolean;
  finalUsesHttps: boolean;
  destinationHostChanged: boolean;
  hasCommonTrackingParameter: boolean;
}

export function getAffiliateLinkSignals(
  originalUrl: string,
  finalUrl: string,
  chainUrls: string[] = [],
): AffiliateLinkSignals {
  const safeParse = (value: string): URL | null => {
    try { return new URL(value); } catch { return null; }
  };
  const original = safeParse(originalUrl);
  const final = safeParse(finalUrl);
  const normalizeHost = (url: URL | null) => url?.hostname.toLowerCase().replace(/^www\./, '') ?? '';

  return {
    originalUsesHttps: original?.protocol === 'https:',
    finalUsesHttps: final?.protocol === 'https:',
    destinationHostChanged: Boolean(original && final && normalizeHost(original) !== normalizeHost(final)),
    hasCommonTrackingParameter: hasCommonAffiliateTrackingParameter([originalUrl, finalUrl, ...chainUrls]),
  };
}
