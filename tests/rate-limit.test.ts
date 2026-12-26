import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkRateLimit, getClientIp, RATE_LIMITS } from '@/lib/rate-limit';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function freshKey(prefix: string): string {
  return prefix + ':' + Math.random();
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

  it('allows bounded dashboard session checks without weakening auth mutation limits', async () => {
    expect(RATE_LIMITS.sessionRead.maxRequests).toBeGreaterThan(RATE_LIMITS.auth.maxRequests);
    const key = freshKey('rl:session-read');
    for (let i = 0; i < RATE_LIMITS.sessionRead.maxRequests; i++) {
      expect((await checkRateLimit(key, RATE_LIMITS.sessionRead)).allowed).toBe(true);
    }
    expect((await checkRateLimit(key, RATE_LIMITS.sessionRead)).allowed).toBe(false);
    expect(RATE_LIMITS.auth.maxRequests).toBe(10);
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

describe('shared Redis rate-limit privacy', () => {
  it('hashes identifiers before writing Redis keys', async () => {
    vi.stubEnv('RATE_LIMIT_DRIVER', 'redis');
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://redis.example.test');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'test-redis-token');
    vi.stubEnv('RATE_LIMIT_HASH_SECRET', 'test-hash-secret');

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify([{ result: 1 }, { result: 1 }]), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await checkRateLimit('free-ai:198.51.100.42', RATE_LIMITS.freeAiDaily);
    expect(result.allowed).toBe(true);

    const commands = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    const redisKey = commands[0][1] as string;
    expect(redisKey).not.toContain('198.51.100.42');
    expect(redisKey).toMatch(/^rl:[a-f0-9]{64}:[0-9]+$/);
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
