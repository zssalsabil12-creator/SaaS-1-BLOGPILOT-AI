import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId, getCurrentUser } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { createPaddleCheckout, isPaddleConfigured } from '@/lib/paddle';
import { apiError } from '@/lib/api-error';

const checkoutSchema = z.object({
  plan: z.enum(['starter', 'pro', 'agency']),
});

export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`paddle-checkout:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
  }

  try {
    if (isPaddleConfigured()) {
      const user = await getCurrentUser(req);
      const url = await createPaddleCheckout({
        userId,
        email: user?.email,
        planId: parsed.data.plan,
      });
      if (url) {
        return NextResponse.json({ ok: true, data: { provider: 'paddle', url, demo: false } });
      }
    }

    return NextResponse.json({ ok: false, error: 'Payment provider not configured' }, { status: 503 });
  } catch (error) {
    console.error('Paddle checkout error:', error);
    return apiError('paddle/checkout', error);
  }
}
