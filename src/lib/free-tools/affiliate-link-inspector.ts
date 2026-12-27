const TRACKING_KEYS = new Set([
  'aff', 'aff_id', 'affid', 'affiliate', 'affiliate_id', 'affiliateid',
  'ref', 'ref_id', 'refid', 'partner', 'partner_id', 'partnerid',
  'pub', 'publisher', 'publisher_id', 'subid', 'sub_id',
  'clickid', 'click_id', 'irclickid', 'linkcode', 'tag', 'associate_id',
]);

export interface AffiliateUrlInspection {
  valid: boolean;
  normalizedUrl?: string;
  hostname?: string;
  trackingParameterNames: string[];
  error?: string;
}

/** Common parameter names are hints, not proof of affiliate attribution. */
export function inspectAffiliateLinkUrl(value: string): AffiliateUrlInspection {
  const candidate = value.trim();
  if (!candidate) return { valid: false, trackingParameterNames: [], error: 'Enter a URL.' };
  if (candidate.length > 2048) {
    return { valid: false, trackingParameterNames: [], error: 'URL is longer than 2,048 characters.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { valid: false, trackingParameterNames: [], error: 'This is not a valid absolute URL.' };
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    return { valid: false, trackingParameterNames: [], error: 'Only HTTP and HTTPS links can be checked.' };
  }
  if (!parsed.hostname) {
    return { valid: false, trackingParameterNames: [], error: 'The URL must include a hostname.' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, trackingParameterNames: [], error: 'URLs containing embedded usernames or passwords are not supported.' };
  }

  const trackingParameterNames = Array.from(new Set(
    Array.from(parsed.searchParams.keys())
      .map((key) => key.trim().toLowerCase())
      .filter((key) => TRACKING_KEYS.has(key) || /^(affiliate|aff|partner|publisher|ref|subid|clickid|irclickid)[_-]/.test(key))
  ));

  return {
    valid: true,
    normalizedUrl: parsed.toString(),
    hostname: parsed.hostname.toLowerCase(),
    trackingParameterNames,
  };
}
