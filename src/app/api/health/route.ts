import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

/**
 * Public production health check (Phase 13). Liveness + dependency
 * reachability only: database round-trip, required-env presence (names,
 * never values), cron configuration state. No secrets, no credentials,
 * no user data, no version strings useful to attackers.
 *
 * Replaces the previous uptime-only probe with dependency checks while
 * keeping the same public, unauthenticated, rate-limit-free contract.
 */
export async function GET() {
  const checks: Record<string, { ok: boolean; detail: string }> = {};

  try {
    await prisma.$queryRaw`SELECT 1`;
    checks['database'] = { ok: true, detail: 'reachable' };
  } catch {
    checks['database'] = { ok: false, detail: 'unreachable' };
  }

  const required = ['AUTH_SECRET', 'ENCRYPTION_KEY', 'DATABASE_URL'];
  const missing = required.filter((k) => !process.env[k] || process.env[k]!.length < 8);
  checks['env'] = missing.length === 0
    ? { ok: true, detail: 'required secrets configured' }
    : { ok: false, detail: `missing: ${missing.join(', ')}` };

  const cron = (process.env['CRON_SECRET'] ?? '').length >= 16;
  checks['cron'] = cron
    ? { ok: true, detail: 'scheduled jobs authenticated' }
    : { ok: false, detail: 'CRON_SECRET not configured — scheduled jobs disabled' };

  const ai = ['GEMINI_API_KEY', 'OPENROUTER_API_KEY', 'GROQ_API_KEY'].some((k) => (process.env[k] ?? '').length > 0);
  checks['ai'] = ai
    ? { ok: true, detail: 'provider configured' }
    : { ok: false, detail: 'no AI provider configured — deterministic fallbacks only' };

  const allOk = Object.values(checks).every((c) => c.ok);
  return NextResponse.json(
    { ok: allOk, data: { status: allOk ? 'healthy' : 'degraded', checks } },
    { status: allOk ? 200 : 503 },
  );
}
