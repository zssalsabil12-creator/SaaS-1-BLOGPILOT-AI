import { getErrorMessage } from '@/lib/catch-unknown';
import { createHmac } from 'node:crypto';
import { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
﻿/**
 * Production-ready rate limiting.
 *
 * Drivers (selected automatically by environment, overridable):
 *   - memory : fixed-window in-memory store. Correct for a single instance /
 *              local development only.
 *   - redis  : fixed-window counter in any Redis-compatible REST endpoint
 *              (Upstash REST API compatible; works across serverless
 *              instances because the counter lives in Redis, not in the
 *              function process).
 *
 * Configuration:
 *   RATE_LIMIT_DRIVER        "memory" | "redis"   (optional override)
 *   UPSTASH_REDIS_REST_URL   REST base URL        (or REDIS_REST_URL)
 *   UPSTASH_REDIS_REST_TOKEN REST bearer token    (or REDIS_REST_TOKEN)
 *
 * In production the Redis driver is selected automatically when REST URL +
 * token are present. Critical AI quotas also use an atomic PostgreSQL fallback
 * when Redis is not configured. These buckets fail CLOSED on storage errors;
 * less critical categories retain their explicit per-route fail mode.
 */

export interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
  /**
   * Fail mode when the driver errors (Phase 13 §14 — explicit per category).
   * false (default): fail OPEN — availability first; abuse bounded by
   *   credits atomicity, AI budgets, and provider quotas underneath.
   * true: fail CLOSED — used only where an outage must never become an
   *   unlimited-spend hole (AI generation spend).
   */
  failClosed?: boolean;
  /** Use a shared PostgreSQL counter in production when Redis is unavailable. */
  databaseBacked?: boolean;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

const CLEANUP_INTERVAL = 60_000;
let lastCleanup = Date.now();

// ---------------------------------------------------------------------------
// Memory driver (development / single-instance)
// ---------------------------------------------------------------------------

const memoryStore = new Map<string, { count: number; resetAt: number }>();

function memoryHit(key: string, windowMs: number): { count: number; resetAt: number } {
  const now = Date.now();
  if (now - lastCleanup >= CLEANUP_INTERVAL) {
    lastCleanup = now;
    for (const [k, entry] of memoryStore) {
      if (entry.resetAt <= now) memoryStore.delete(k);
    }
  }

  const entry = memoryStore.get(key);
  if (!entry || entry.resetAt <= now) {
    const fresh = { count: 1, resetAt: now + windowMs };
    memoryStore.set(key, fresh);
    return fresh;
  }
  entry.count += 1;
  return entry;
}

// ---------------------------------------------------------------------------
// Redis driver (Upstash REST-compatible)
// ---------------------------------------------------------------------------

function getRedisRestConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.REDIS_REST_TOKEN;
  if (url?.trim() && token?.trim()) return { url: url.trim().replace(/\/+$/, ''), token: token.trim() };
  return null;
}

function hashRateLimitIdentifier(identifier: string): string {
  const hashSecret =
    process.env.RATE_LIMIT_HASH_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.ENCRYPTION_KEY;
  if (!hashSecret) throw new Error('A server-side secret is required for shared rate-limit hashing');
  return createHmac('sha256', hashSecret).update(identifier).digest('hex');
}
async function redisHit(key: string, windowMs: number): Promise<{ count: number; resetAt: number }> {
  const cfg = getRedisRestConfig()!;
  const now = Date.now();
  const bucket = Math.floor(now / windowMs);
  // Never place raw IP addresses or user identifiers in Redis keys.
  const redisKey = 'rl:' + hashRateLimitIdentifier(key) + ':' + bucket;
  const resetAt = (bucket + 1) * windowMs;

  // Single round-trip: INCR then conditional PEXPIRE (only when count === 1).
  const res = await fetch(`${cfg.url}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify([
      ['INCR', redisKey],
      ['EXPIRE', redisKey, Math.ceil(windowMs / 1000) + 1, 'NX'],
    ]),
    signal: AbortSignal.timeout(3000),
  });

  if (!res.ok) throw new Error(`Redis rate-limit request failed (${res.status})`);
  const data = await res.json();
  const count = Number(data?.[0]?.result ?? 1);
  return { count, resetAt };
}

// ---------------------------------------------------------------------------
// Shared PostgreSQL counter for critical public-AI quotas
// ---------------------------------------------------------------------------

let lastDatabaseCleanupAt = Date.now();

async function postgresHit(
  identifier: string,
  windowMs: number,
): Promise<{ count: number; resetAt: number }> {
  const nowMs = Date.now();
  const now = new Date(nowMs);
  const windowEnd = new Date((Math.floor(nowMs / windowMs) + 1) * windowMs);
  // Use a keyed HMAC so the stored digest cannot be brute-forced against a
  // predictable IP-address space. The raw client identifier is never stored.
  const hashSecret =
    process.env.RATE_LIMIT_HASH_SECRET ||
    process.env.AUTH_SECRET ||
    process.env.ENCRYPTION_KEY;
  if (!hashSecret) throw new Error('A server-side secret is required for shared AI quota hashing');
  const id = createHmac('sha256', hashSecret).update(identifier).digest('hex');

  const rows = await prisma.$queryRaw<Array<{ count: number; resetAt: Date }>>(Prisma.sql`
    INSERT INTO "AiRateLimitBucket" ("id", "count", "resetAt", "createdAt", "updatedAt")
    VALUES (${id}, 1, ${windowEnd}, ${now}, ${now})
    ON CONFLICT ("id") DO UPDATE SET
      "count" = CASE
        WHEN "AiRateLimitBucket"."resetAt" <= ${now} THEN 1
        ELSE "AiRateLimitBucket"."count" + 1
      END,
      "resetAt" = CASE
        WHEN "AiRateLimitBucket"."resetAt" <= ${now} THEN EXCLUDED."resetAt"
        ELSE "AiRateLimitBucket"."resetAt"
      END,
      "updatedAt" = ${now}
    RETURNING "count", "resetAt"
  `);

  if (!rows[0]) throw new Error('PostgreSQL rate-limit counter returned no row');

  // Keep only active client hashes. Cleanup runs at most once per warm process
  // per day and never blocks the current request.
  if (nowMs - lastDatabaseCleanupAt >= 24 * 60 * 60 * 1000) {
    lastDatabaseCleanupAt = nowMs;
    void prisma.aiRateLimitBucket.deleteMany({
      where: { id: { not: 'system-cleanup' }, updatedAt: { lt: new Date(nowMs - 30 * 24 * 60 * 60 * 1000) } },
    }).catch((error) => {
      console.warn('[rate-limit] stale AI quota cleanup failed:', getErrorMessage(error));
    });
  }

  return {
    count: Number(rows[0].count),
    resetAt: new Date(rows[0].resetAt).getTime(),
  };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

function resolveDriver(): 'memory' | 'redis' {
  const explicit = (process.env.RATE_LIMIT_DRIVER || '').trim().toLowerCase();
  if (explicit === 'redis') return getRedisRestConfig() ? 'redis' : 'memory';
  if (explicit === 'memory') return 'memory';
  // Automatic: production + configured Redis -> shared counter.
  return process.env.NODE_ENV === 'production' && getRedisRestConfig() ? 'redis' : 'memory';
}

export async function checkRateLimit(
  identifier: string,
  config: RateLimitConfig,
): Promise<RateLimitResult> {
  const driver = resolveDriver();
  const useDatabase =
    config.databaseBacked === true &&
    process.env.NODE_ENV === 'production' &&
    driver === 'memory';
  const activeDriver = useDatabase ? 'postgres' : driver;

  try {
    const { count, resetAt } = useDatabase
      ? await postgresHit(identifier, config.windowMs)
      : driver === 'redis'
        ? await redisHit(identifier, config.windowMs)
        : memoryHit(identifier, config.windowMs);

    if (count > config.maxRequests) {
      return { allowed: false, remaining: 0, resetAt };
    }
    return { allowed: true, remaining: Math.max(0, config.maxRequests - count), resetAt };
  } catch (err) {
    console.error(`[rate-limit] ${activeDriver} driver failed, failing ${config.failClosed ? 'CLOSED' : 'open'}:`, getErrorMessage(err) || err);
    if (config.failClosed) {
      return { allowed: false, remaining: 0, resetAt: Date.now() + config.windowMs };
    }
    return { allowed: true, remaining: config.maxRequests, resetAt: Date.now() + config.windowMs };
  }
}

export const RATE_LIMITS = {
  login: { windowMs: 15 * 60 * 1000, maxRequests: 10 },
  signup: { windowMs: 60 * 60 * 1000, maxRequests: 5 },
  // AI spend: fail closed and use a shared PostgreSQL counter when Redis
  // is absent, so Netlify instances cannot each grant a separate 3/minute quota.
  generate: {
    windowMs: 60 * 1000,
    maxRequests: 3,
    failClosed: true,
    databaseBacked: true,
  },
  publicApi: { windowMs: 60 * 1000, maxRequests: 30 },
  publicAnalyzer: { windowMs: 60 * 1000, maxRequests: 6 },
  auth: { windowMs: 60 * 1000, maxRequests: 10 },
  // Session profile checks happen during workspace boot and payment reconciliation.
  // Keep them bounded, but separate from the stricter auth-action bucket.
  sessionRead: { windowMs: 60 * 1000, maxRequests: 60 },
  // Agency console: one user action fans out to ~3 calls (mutate + reloads),
  // so the shared `auth` bucket (10/min) false-positives real setup flows.
  agency: { windowMs: 60 * 1000, maxRequests: 30 },
  // Daily per-IP cap for public free-tool model calls. It is enforced by
  // the AI orchestrator only when a model is actually called, so validation
  // failures, deterministic heuristics and cache hits do not consume quota.
  // Chunked tools consume one unit per model-provider attempt. Redis is
  // preferred; production falls back to an atomic PostgreSQL counter if Redis
  // is absent. The database bucket key is hashed and fails closed on DB errors.
  freeAiDaily: {
    windowMs: 24 * 60 * 60 * 1000,
    maxRequests: 25,
    failClosed: true,
    databaseBacked: true,
  },
} as const;

/**
 * Trusted-proxy gate for header-derived client IPs.
 *
 * `x-forwarded-for` / `x-real-ip` are trivially spoofable on a directly
 * exposed host, which would let anyone rotate per-IP rate-limit buckets.
 * They are only trusted when the app is known to sit behind a proxy that
 * overwrites them (Vercel, Caddy, Nginx), i.e. `TRUST_PROXY=1` or a
 * production build (production deploys are always proxy-terminated here).
 */
function trustProxy(): boolean {
  return process.env.TRUST_PROXY === '1' || process.env.NODE_ENV === 'production';
}

export function getClientIp(req: Request): string {
  if (!trustProxy()) return 'unknown';
  const xff = req.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0]?.trim() || 'unknown';
  const real = req.headers.get('x-real-ip');
  return real?.trim() || 'unknown';
}
