import prisma from '@/lib/prisma';

/**
 * Central, dependency-free helpers for narrowing `unknown` errors in
 * catch blocks. Replaces the previous `catch (err: any)` pattern:
 * reads only well-known fields, never throws, and never leaks internals
 * to API responses (callers decide what to expose).
 */

/** Narrowed access to a string `message` on an unknown thrown value. */
export function getErrorMessage(err: unknown, fallback = 'Request failed'): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  if (err && typeof err === 'object' && 'message' in err) {
    const m = (err as { message?: unknown }).message;
    if (typeof m === 'string' && m.length > 0) return m;
  }
  return fallback;
}

/** HTTP status carried by framework errors (createError / statusCode), else fallback. */
export function getErrorStatus(err: unknown, fallback = 500): number {
  if (err && typeof err === 'object' && 'statusCode' in err) {
    const s = (err as { statusCode?: unknown }).statusCode;
    if (typeof s === 'number' && s >= 400 && s <= 599) return s;
  }
  if (err && typeof err === 'object' && 'status' in err) {
    const s = (err as { status?: unknown }).status;
    if (typeof s === 'number' && s >= 400 && s <= 599) return s;
  }
  return fallback;
}

/** Prisma error code (e.g. 'P2002' unique-constraint) from an unknown thrown value. */
export function getPrismaCode(err: unknown): string | null {
  if (err && typeof err === 'object' && 'code' in err) {
    const c = (err as { code?: unknown }).code;
    if (typeof c === 'string' && /^P\d{4}$/.test(c)) return c;
  }
  return null;
}
