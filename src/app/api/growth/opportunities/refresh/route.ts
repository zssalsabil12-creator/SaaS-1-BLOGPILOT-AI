import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { detectGrowthOpportunities } from '@/lib/growth/detector';
import { persistDetectionResults } from '@/lib/growth/opportunity-store';

const bodySchema = z.object({
  siteId: z.string().max(64).nullish(),
});

/**
 * Refresh: Detect → Normalize → Upsert → Expire stale → summary.
 * Idempotent: re-running with the same workspace state changes nothing
 * except lastSeenAt. Terminal rows (COMPLETED/DISMISSED) are never
 * resurrected or expired here.
 */
export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`growth-refresh:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests — refresh is rate limited.' }, { status: 429 });
  }
  let body: unknown = {};
  try {
    const text = await req.text();
    body = text.trim().length > 0 ? (JSON.parse(text) as unknown) : {};
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
  }
  try {
    const siteId = parsed.data.siteId ?? null;
    const detected = await detectGrowthOpportunities(userId, siteId);
    const summary = await persistDetectionResults(userId, siteId, detected.items);
    return NextResponse.json({ ok: true, data: { ...summary, sources: detected.sources } });
  } catch (error) {
    console.error('growth refresh error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to refresh opportunities' }, { status: 500 });
  }
}
