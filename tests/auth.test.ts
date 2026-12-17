import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/prisma', () => ({
  default: {
    revokedSession: {
      create: vi.fn().mockResolvedValue({ id: 'revoked' }),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      findUnique: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue(null),
    },
  },
}));

import {
  createSessionToken,
  getAuthConfigurationIssue,
  getAuthenticatedUserId,
  getCurrentUserId,
  hashPassword,
  verifyPassword,
  verifySessionToken,
} from '@/lib/auth';

const SECRET = 'unit-test-auth-secret-0123456789abcdef';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('password hashing', () => {
  it('hashes with a per-call salt and verifies correctly', () => {
    const h1 = hashPassword('correct horse');
    const h2 = hashPassword('correct horse');
    expect(h1).not.toBe(h2);
    expect(verifyPassword('correct horse', h1)).toBe(true);
    expect(verifyPassword('correct horse', h2)).toBe(true);
    expect(verifyPassword('wrong', h1)).toBe(false);
  });

  it('rejects malformed stored hashes instead of throwing', () => {
    expect(verifyPassword('x', 'no-colon-here')).toBe(false);
    expect(verifyPassword('x', '')).toBe(false);
  });
});

describe('session tokens', () => {
  it('signs and verifies a token round-trip', () => {
    vi.stubEnv('AUTH_SECRET', SECRET);
    const token = createSessionToken({ userId: 'u1', email: 'a@b.com', name: 'A' });
    expect(verifySessionToken(token)).toEqual({ userId: 'u1', email: 'a@b.com', name: 'A' });
  });

  it('rejects a tampered payload even with a valid-looking signature', () => {
    vi.stubEnv('AUTH_SECRET', SECRET);
    const token = createSessionToken({ userId: 'u1' });
    const signature = token.split('.')[1];
    const forged = Buffer.from(JSON.stringify({ userId: 'attacker', exp: Date.now() + 1e12 })).toString('base64url');
    expect(verifySessionToken(`${forged}.${signature}`)).toBeNull();
  });

  it('rejects a token signed with a different secret', () => {
    vi.stubEnv('AUTH_SECRET', SECRET);
    const token = createSessionToken({ userId: 'u1' });
    vi.stubEnv('AUTH_SECRET', 'another-secret-value-abcdefghijkl');
    expect(verifySessionToken(token)).toBeNull();
  });

  it('rejects malformed tokens', () => {
    vi.stubEnv('AUTH_SECRET', SECRET);
    expect(verifySessionToken('garbage')).toBeNull();
    expect(verifySessionToken('a.b.c')).toBeNull();
    expect(verifySessionToken('')).toBeNull();
  });

  it('rejects expired tokens', () => {
    vi.stubEnv('AUTH_SECRET', SECRET);
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const token = createSessionToken({ userId: 'u1' });
    vi.setSystemTime(new Date('2026-02-15T00:00:00Z'));
    expect(verifySessionToken(token)).toBeNull();
  });
});

describe('request auth resolution', () => {
  it('reads the user id from the auth_session cookie', () => {
    vi.stubEnv('AUTH_SECRET', SECRET);
    const token = createSessionToken({ userId: 'u1' });
    const req = new Request('http://localhost/api/x', {
      headers: { cookie: `auth_session=${encodeURIComponent(token)}` },
    });
    expect(getCurrentUserId(req)).toBe('u1');
  });

  it('prefers the Authorization bearer header', () => {
    vi.stubEnv('AUTH_SECRET', SECRET);
    const cookieToken = createSessionToken({ userId: 'cookie-user' });
    const bearerToken = createSessionToken({ userId: 'bearer-user' });
    const req = new Request('http://localhost/api/x', {
      headers: {
        authorization: `Bearer ${bearerToken}`,
        cookie: `auth_session=${encodeURIComponent(cookieToken)}`,
      },
    });
    expect(getCurrentUserId(req)).toBe('bearer-user');
  });

  it('returns null without auth', () => {
    expect(getCurrentUserId()).toBeNull();
    expect(getCurrentUserId(new Request('http://localhost/api/x'))).toBeNull();
  });

  it('resolves authenticated id with revocation check for a bearer token', async () => {
    vi.stubEnv('AUTH_SECRET', SECRET);
    const token = createSessionToken({ userId: 'u1' });
    const req = new Request('http://localhost/api/x', {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(await getAuthenticatedUserId(req)).toBe('u1');
  });
});

describe('production auth configuration', () => {
  it('requires a strong session secret', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('DATABASE_URL', 'postgresql://db.example.com/app');
    vi.stubEnv('AUTH_SECRET', 'short-secret');
    expect(getAuthConfigurationIssue()).toBe('AUTH_SECRET_TOO_SHORT');
  });

  it('requires a PostgreSQL database in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('AUTH_SECRET', SECRET);
    vi.stubEnv('DATABASE_URL', 'file:./dev.db');
    expect(getAuthConfigurationIssue()).toBe('DATABASE_URL_MUST_BE_POSTGRES');
  });

  it('accepts a strong secret and PostgreSQL URL in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('AUTH_SECRET', SECRET);
    vi.stubEnv('DATABASE_URL', 'postgresql://db.example.com/app');
    expect(getAuthConfigurationIssue()).toBeNull();
  });

  it('keeps SQLite available for local development', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('AUTH_SECRET', SECRET);
    vi.stubEnv('DATABASE_URL', 'file:./dev.db');
    expect(getAuthConfigurationIssue()).toBeNull();
  });
});


describe('production auth configuration failures', () => {
  it('reports a missing auth secret before any account write', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('DATABASE_URL', 'postgresql://db.example.com/app');
    vi.stubEnv('AUTH_SECRET', '');
    expect(getAuthConfigurationIssue()).toBe('AUTH_SECRET_MISSING');
  });

  it('requires a database URL in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('AUTH_SECRET', SECRET);
    vi.stubEnv('DATABASE_URL', '');
    expect(getAuthConfigurationIssue()).toBe('DATABASE_URL_MISSING');
  });
});
