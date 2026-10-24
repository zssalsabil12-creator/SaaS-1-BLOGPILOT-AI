import { beforeEach, describe, expect, it, vi } from 'vitest';

const dnsMocks = vi.hoisted(() => ({
  resolve4: vi.fn(),
  resolve6: vi.fn(),
}));

vi.mock('node:dns', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:dns')>();
  // url-validator uses `import dns from 'node:dns'` (CJS interop → the
  // `default`/exports object's `.promises`), so overriding the real promises
  // namespace on the actual module is what the SUT will actually see.
  const promised = (actual as unknown as { promises: { resolve4: unknown; resolve6: unknown } }).promises;
  promised.resolve4 = dnsMocks.resolve4;
  promised.resolve6 = dnsMocks.resolve6;
  return actual as typeof import('node:dns');
});

import { validateFetchUrl } from '@/lib/url-validator';

beforeEach(() => {
  dnsMocks.resolve4.mockReset();
  dnsMocks.resolve6.mockReset();
  dnsMocks.resolve4.mockResolvedValue(['93.184.216.34']);
  dnsMocks.resolve6.mockResolvedValue(['2606:2800:220:1:248:1893:25c8:1946']);
  vi.unstubAllEnvs();
});

describe('validateFetchUrl — protocol & syntax', () => {
  it('accepts public http(s) URLs', async () => {
    expect((await validateFetchUrl('https://example.com/article')).ok).toBe(true);
    expect((await validateFetchUrl('http://example.com')).ok).toBe(true);
  });

  it('rejects malformed and non-http protocols', async () => {
    expect((await validateFetchUrl('not a url')).ok).toBe(false);
    expect((await validateFetchUrl('ftp://example.com')).ok).toBe(false);
    expect((await validateFetchUrl('file:///etc/passwd')).ok).toBe(false);
    expect((await validateFetchUrl('javascript:alert(1)')).ok).toBe(false);
  });
});

describe('validateFetchUrl — SSRF defenses', () => {
  it('blocks literal private/loopback addresses and metadata endpoints', async () => {
    expect((await validateFetchUrl('http://127.0.0.1/')).ok).toBe(false);
    expect((await validateFetchUrl('http://0.0.0.0/')).ok).toBe(false);
    expect((await validateFetchUrl('http://192.168.1.1/')).ok).toBe(false);
    expect((await validateFetchUrl('http://10.0.0.5/')).ok).toBe(false);
    expect((await validateFetchUrl('http://172.16.0.1/')).ok).toBe(false);
    expect((await validateFetchUrl('http://172.31.255.255/')).ok).toBe(false);
    expect((await validateFetchUrl('http://169.254.169.254/latest/meta-data/')).ok).toBe(false);
    expect((await validateFetchUrl('http://100.64.0.1/')).ok).toBe(false);
    expect((await validateFetchUrl('http://198.18.0.1/')).ok).toBe(false);
  });

  it('blocks private hostnames', async () => {
    expect((await validateFetchUrl('http://localhost/')).ok).toBe(false);
    expect((await validateFetchUrl('http://metadata.google.internal/')).ok).toBe(false);
  });

  it('blocks hosts whose DNS resolves to a private IPv4 (rebinding-style)', async () => {
    dnsMocks.resolve4.mockResolvedValue(['10.0.0.5']);
    const r = await validateFetchUrl('https://evil-attacker.test/');
    expect(r.ok).toBe(false);
    expect(r.error).toContain('private');
  });

  it('blocks IPv6 loopback and link-local resolution', async () => {
    dnsMocks.resolve4.mockRejectedValue(new Error('no A record'));
    dnsMocks.resolve6.mockResolvedValue(['::1']);
    expect((await validateFetchUrl('https://v6-target.test/')).ok).toBe(false);
    dnsMocks.resolve6.mockResolvedValue(['fe80::1']);
    expect((await validateFetchUrl('https://v6-target.test/')).ok).toBe(false);
    dnsMocks.resolve6.mockResolvedValue(['fd00::1']);
    expect((await validateFetchUrl('https://v6-target.test/')).ok).toBe(false);
  });

  it('checks both address families and fails closed when DNS cannot resolve', async () => {
    dnsMocks.resolve4.mockResolvedValue(['93.184.216.34']);
    dnsMocks.resolve6.mockResolvedValue(['::ffff:192.168.1.10']);
    expect((await validateFetchUrl('https://dual-stack-target.test/')).ok).toBe(false);

    dnsMocks.resolve4.mockRejectedValue(new Error('no A record'));
    dnsMocks.resolve6.mockRejectedValue(new Error('no AAAA record'));
    expect((await validateFetchUrl('https://unresolvable-target.test/')).ok).toBe(false);
  });

  it('passes when DNS resolves to public addresses', async () => {
    expect((await validateFetchUrl('https://example.com/')).ok).toBe(true);
  });

  it('honors an explicit admin allowlist (SSRF_ALLOWLIST)', async () => {
    vi.stubEnv('SSRF_ALLOWLIST', '10.0.0.5,cms.internal');
    expect((await validateFetchUrl('http://10.0.0.5/')).ok).toBe(true);
    expect((await validateFetchUrl('http://cms.internal/wp-json')).ok).toBe(true);
  });
});