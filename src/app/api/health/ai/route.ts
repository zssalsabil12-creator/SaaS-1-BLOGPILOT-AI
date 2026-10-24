import { NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/auth';
import { getGeminiKeyVersionLabel } from '@/lib/secrets';
import { getAiHealthOverview } from '@/lib/ai-health';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';

/**
 * Internal AI configuration health check.
 *
 * Reports ONLY a coarse status — never the key value, secret version value,
 * or any authentication material:
 *   configured            — at least one provider key present and accepted
 *   not_configured        — no key present in the environment
 *   invalid               — key present but rejected by the provider
 *   temporarily_unavailable — provider unreachable / rate limited / erroring
 *
 * Probing refreshes the in-memory health cache used by the self-healing
 * provider selection, so a single hit here can re-align traffic if a key
 * rotates or a provider recovers.
 */
export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }

  // Probing costs outbound requests; keep it rate limited per user.
  const rl = await checkRateLimit(`ai-health:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }

  const { overall, providers } = await getAiHealthOverview();

  return NextResponse.json({
    ok: true,
    ai: overall,
    providers,
    ...(getGeminiKeyVersionLabel() ? { version: getGeminiKeyVersionLabel() } : {}),
  });
}