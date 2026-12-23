import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId, getCurrentUser } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import prisma from '@/lib/prisma';
import { createPolarCheckout, isPolarConfigured } from '@/lib/polar';
import { apiError } from '@/lib/api-error';

const checkoutSchema = z.object({
  plan: z.enum(['starter', 'pro', 'agency']),
});

const ACTIVE_STATUSES = new Set(['active', 'trialing', 'past_due', 'paused']);

export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }

  const rateLimit = await checkRateLimit(`polar-checkout:${userId}`, RATE_LIMITS.auth);
  if (!rateLimit.allowed) {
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
    return NextResponse.json({ ok: false, error: 'Invalid plan selection' }, { status: 400 });
  }

  if (!isPolarConfigured()) {
    return NextResponse.json({ ok: false, error: 'Polar payments are not configured yet.' }, { status: 503 });
  }

  try {
    const existing = await prisma.subscription.findUnique({
      where: { userId },
      select: { plan: true, status: true },
    });
    if (
      existing &&
      existing.plan !== 'free' &&
      ACTIVE_STATUSES.has(existing.status.toLowerCase())
    ) {
      return NextResponse.json({
        ok: false,
        error: 'You already have a subscription. Open the Polar billing portal to change or cancel your plan.',
        code: 'manage_existing_subscription',
      }, { status: 409 });
    }

    const user = await getCurrentUser(req);
    const url = await createPolarCheckout({
      userId,
      email: user?.email,
      planId: parsed.data.plan,
      // Netlify supplies this trusted edge header from the connecting client.
      // Forward only a single syntactically valid address; never trust X-Forwarded-For.
      customerIpAddress: req.headers.get('x-nf-client-connection-ip'),
    });

    return NextResponse.json({
      ok: true,
      data: { provider: 'polar', url, demo: false },
    });
  } catch (error) {
    console.error('Polar checkout error:', error);
    return apiError('polar/checkout', error);
  }
}
