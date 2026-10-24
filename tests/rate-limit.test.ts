import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkRateLimit, getClientIp, RATE_LIMITS } from '@/lib/rate-limit';

afterEach(() => {
  vi.unstubAllEnvs();
});

function freshKey(prefix: string): string {
  return `${prefix}:${Math.random()}`;
}

describe('checkRateLimit (memory driver)', () => {
  it('allows up to maxRequests then blocks', async () => {
    const key = freshKey('rl:basic');
    const cfg = { windowMs: 60_000, maxRequests: 3 };
    for (let i = 0; i < 3; i++) {
      expect((await checkRateLimit(key, cfg)).allowed).toBe(true);
    }
    const blocked = await checkRateLimit(key, cfg);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
  });

  it('excises distinct identifiers independently', async () => {
    const keyA = freshKey('rl:a');
    const keyB = freshKey('rl:b');
    const cfg = { windowMs: 60_000, maxRequests: 3 };
    for (let i = 0; i < 3; i++) await checkRateLimit(keyA, cfg);
    expect((await checkRateLimit(keyA, cfg)).allowed).toBe(false);
    expect((await checkRateLimit(keyB, cfg)).allowed).toBe(true);
  });

  it('exposes a future resetAt when blocked', async () => {
    const key = freshKey('rl:reset');
    await checkRateLimit(key, RATE_LIMITS.publicAnalyzer);
    await checkRateLimit(key, RATE_LIMITS.publicAnalyzer);
    await checkRateLimit(key, RATE_LIMITS.publicAnalyzer);
    await checkRateLimit(key, RATE_LIMITS.publicAnalyzer);
    await checkRateLimit(key, RATE_LIMITS.publicAnalyzer);
    await checkRateLimit(key, RATE_LIMITS.publicAnalyzer);
    const blocked = await checkRateLimit(key, RATE_LIMITS.publicAnalyzer);
    expect(blocked.allowed).toBe(false);
    expect(blocked.resetAt).toBeGreaterThan(Date.now());
  });
});

describe('getClientIp — trust boundary', () => {
  it('ignores spoofed X-Forwarded-For when the proxy is not trusted', () => {
    vi.stubEnv('TRUST_PROXY', '');
    expect(process.env.NODE_ENV).not.toBe('production');
    const req = new Request('http://localhost/', {
      headers: { 'x-forwarded-for': '1.2.3.4', 'x-real-ip': '5.6.7.8' },
    });
    expect(getClientIp(req)).toBe('unknown');
  });

  it('trusts X-Forwarded-For when TRUST_PROXY=1 and takes the leftmost hop', () => {
    vi.stubEnv('TRUST_PROXY', '1');
    const req = new Request('http://localhost/', {
      headers: { 'x-forwarded-for': '9.9.9.9, 10.0.0.1', 'x-real-ip': '8.8.8.8' },
    });
    expect(getClientIp(req)).toBe('9.9.9.9');
  });

  it('falls back to X-Real-IP when no X-Forwarded-For exists under a trusted proxy', () => {
    vi.stubEnv('TRUST_PROXY', '1');
    const req = new Request('http://localhost/', {
      headers: { 'x-real-ip': '7.7.7.7' },
    });
    expect(getClientIp(req)).toBe('7.7.7.7');
  });
});