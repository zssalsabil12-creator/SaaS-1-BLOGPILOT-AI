import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { matchMonetization } from '@/lib/growth/monetization';

const querySchema = z.object({
  articleId: z.string().max(64).optional(),
});

export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`growth-mon:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const url = new URL(req.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid query' }, { status: 400 });
  }
  try {
    const data = await matchMonetization(userId, parsed.data.articleId ?? null);
    return NextResponse.json({ ok: true, data: { ...data, note: 'Matches use your real campaigns + tracked links. Add rel="sponsored" on affiliate links.' } });
  } catch (error) {
    console.error('growth monetization error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to match offers' }, { status: 500 });
  }
}
