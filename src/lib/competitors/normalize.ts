/**
 * Competitor domain normalization (pure, Phase 7).
 *
 * A tracked competitor is identified by its normalized host. Input may be a
 * bare domain, a full URL, or host with port/path — all fold to the same key
 * so `example.com`, `https://www.example.com/pricing`, and `EXAMPLE.COM`
 * never create duplicate tracking rows.
 */

const BLOCKED_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  'metadata.google.internal',
  '169.254.169.254',
]);

function isPrivateIpLiteral(host: string): boolean {
  if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) {
    if (host === '127.0.0.1' || host === '0.0.0.0' || host === '169.254.169.254') return true;
    if (host.startsWith('10.')) return true;
    if (host.startsWith('192.168.')) return true;
    const m = host.match(/^172\.(\d+)\./);
    if (m) {
      const second = parseInt(m[1], 10);
      if (second >= 16 && second <= 31) return true;
    }
  }
  return host === '::1';
}

/**
 * Normalize user input to a bare host, or null when it cannot be a public
 * website domain. Rejects IP literals, localhost, metadata hosts, and
 * non-registrable single labels — tracking those can never yield SERP data.
 */
export function normalizeDomain(input: string): string | null {
  const raw = (input || '').trim().toLowerCase();
  if (!raw || raw.length > 253) return null;
  let host = raw;
  if (!/^[a-z0-9+.-]+:\/\//.test(raw)) {
    host = `https://${raw}`;
  }
  let parsed: URL;
  try {
    parsed = new URL(host);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  let hostname = parsed.hostname.toLowerCase();
  if (hostname.startsWith('www.')) hostname = hostname.slice(4);
  if (!hostname || hostname.length > 253) return null;
  if (BLOCKED_HOSTS.has(hostname) || isPrivateIpLiteral(hostname)) return null;
  // Must look like a registrable domain: at least one dot, valid labels.
  if (!hostname.includes('.')) return null;
  if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/.test(hostname)) return null;
  const tld = hostname.split('.').pop() as string;
  if (/^\d+$/.test(tld)) return null;
  return hostname;
}

/** True when a SERP result URL belongs to the tracked competitor domain. */
export function sameDomain(resultUrl: string, domain: string): boolean {
  try {
    let host = new URL(resultUrl).hostname.toLowerCase();
    if (host.startsWith('www.')) host = host.slice(4);
    return host === domain || host.endsWith(`.${domain}`);
  } catch {
    return false;
  }
}
