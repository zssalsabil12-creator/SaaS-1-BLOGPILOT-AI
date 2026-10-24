import dns from 'node:dns';
import net from 'node:net';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  'metadata.google.internal',
  '169.254.169.254',
]);

/**
 * Admin-configured allowlist (SSRF_ALLOWLIST="cms.internal,10.0.0.5").
 * Hosts on this list bypass private-range blocking so self-hosted CMS
 * targets on private networks work. Empty by default — the guard stays
 * fully closed unless an operator explicitly opens specific hosts.
 */
function getAllowlistedHosts(): Set<string> {
  return new Set(
    (process.env.SSRF_ALLOWLIST || '')
      .split(',')
      .map(s => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const octets = ip.split('.').map(Number);
    const [first, second] = octets;
    if (octets.some(octet => !Number.isInteger(octet) || octet < 0 || octet > 255)) return true;
    return (
      first === 0 ||
      first === 10 ||
      first === 127 ||
      (first === 100 && second >= 64 && second <= 127) ||
      (first === 169 && second === 254) ||
      (first === 172 && second >= 16 && second <= 31) ||
      (first === 192 && second === 0) ||
      (first === 192 && second === 168) ||
      (first === 198 && second >= 18 && second <= 19) ||
      first >= 224
    );
  }

  if (!net.isIPv6(ip)) return true;

  const normalizedIp = ip.replace(/(\d+\.\d+\.\d+\.\d+)$/, value => {
    const octets = value.split('.').map(Number);
    if (octets.length !== 4 || octets.some(octet => !Number.isInteger(octet) || octet < 0 || octet > 255)) return value;
    return `${((octets[0] << 8) | octets[1]).toString(16)}:${((octets[2] << 8) | octets[3]).toString(16)}`;
  });
  const groups = normalizedIp.toLowerCase().split('::');
  if (groups.length > 2) return true;
  const parseGroups = (value: string): number[] => value
    .split(':')
    .filter(Boolean)
    .map(group => Number.parseInt(group, 16));
  const left = parseGroups(groups[0]);
  const right = groups.length === 2 ? parseGroups(groups[1]) : [];
  const missing = 8 - left.length - right.length;
  if (missing < 0 || (groups.length === 1 && missing !== 0)) return true;
  const expanded = groups.length === 2
    ? [...left, ...Array.from({ length: missing }, () => 0), ...right]
    : [...left, ...right];
  if (expanded.length !== 8 || expanded.some(group => !Number.isInteger(group) || group < 0 || group > 0xffff)) return true;

  const isUnspecified = expanded.every(group => group === 0);
  const isLoopback = expanded.slice(0, 7).every(group => group === 0) && expanded[7] === 1;
  const mappedIpv4 = `${expanded[6] >> 8}.${expanded[6] & 0xff}.${expanded[7] >> 8}.${expanded[7] & 0xff}`;
  return (
    isUnspecified ||
    isLoopback ||
    (expanded[0] & 0xfe00) === 0xfc00 ||
    (expanded[0] & 0xffc0) === 0xfe80 ||
    (expanded[0] & 0xff00) === 0xff00 ||
    (expanded.slice(0, 5).every(group => group === 0) && expanded[5] === 0xffff && isPrivateIp(mappedIpv4))
  );
}

export async function validateFetchUrl(urlString: string): Promise<{ ok: boolean; error?: string }> {
  let parsed: URL;
  try {
    parsed = new URL(urlString);
  } catch {
    return { ok: false, error: 'Invalid URL format' };
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    return { ok: false, error: 'Only HTTP and HTTPS URLs are allowed' };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');

  // Operator-approved hosts skip all private-range checks.
  if (getAllowlistedHosts().has(hostname)) {
    return { ok: true };
  }

  if (BLOCKED_HOSTNAMES.has(hostname)) {
    return { ok: false, error: 'Fetching internal/private URLs is not allowed' };
  }

  if (/^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname)) {
    if (isPrivateIp(hostname)) {
      return { ok: false, error: 'Fetching private IP addresses is not allowed' };
    }
  }

  const [ipv4Result, ipv6Result] = await Promise.allSettled([
    dns.promises.resolve4(hostname),
    dns.promises.resolve6(hostname),
  ]);
  const addresses = [
    ...(ipv4Result.status === 'fulfilled' ? ipv4Result.value : []),
    ...(ipv6Result.status === 'fulfilled' ? ipv6Result.value : []),
  ];
  for (const addr of addresses) {
    if (isPrivateIp(addr)) {
      return { ok: false, error: 'URL resolves to a private/internal IP address' };
    }
  }
  if (addresses.length === 0) {
    return { ok: false, error: 'URL hostname could not be resolved safely' };
  }

  return { ok: true };
}
