import { NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { getIntegrationHealth } from '@/lib/integrations/health';

/**
 * Unified integration-health endpoint (internal only).
 *
 * Reports a coarse lifecycle status per integration. Never returns keys,
 * tokens, or raw provider error strings.
 *
 * Query param ?network=1 opts into live AI provider probes (they cost outbound
 * requests). By default the endpoint is cheap (DB reads + env checks).
 */
export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }

  const rl = await checkRateLimit(`integrations-health:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }

  const url = new URL(req.url);
  const network = url.searchParams.get('network') === '1';

  try {
    const integrations = await getIntegrationHealth(userId, { withNetwork: network });
    return NextResponse.json({ ok: true, integrations });
  } catch (error) {
    console.error('integrations-health error:', error);
    return NextResponse.json({ ok: false, error: 'Failed to compute integration health.' }, { status: 500 });
  }
}
