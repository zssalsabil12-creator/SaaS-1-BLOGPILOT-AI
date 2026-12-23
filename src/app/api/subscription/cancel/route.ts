import { NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import prisma from '@/lib/prisma';
import { cancelPaddleSubscriptionForUser } from '@/lib/paddle';
import { createPolarCustomerPortalSession, isPolarConfigured } from '@/lib/polar';
import { apiError } from '@/lib/api-error';

export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const rateLimit = await checkRateLimit(`subscription-portal:${userId}`, RATE_LIMITS.auth);
  if (!rateLimit.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }

  try {
    // Preserve cancellation for accounts whose subscription predates the
    // Polar migration. Paddle checkout is retired; this path is cancellation-only.
    const existing = await prisma.subscription.findUnique({
      where: { userId },
      select: { paddleSubscriptionId: true },
    });

    if (existing?.paddleSubscriptionId) {
      if (!process.env.PADDLE_API_KEY) {
        return NextResponse.json({
          ok: false,
          error: 'This is a legacy Paddle subscription. Use the subscription-management link in your Paddle receipt or visit paddle.net to cancel it.',
          code: 'legacy_paddle_subscription',
        }, { status: 409 });
      }

      const legacy = await cancelPaddleSubscriptionForUser(userId);
      if (legacy.paddleSubscription) {
        return NextResponse.json({
          ok: true,
          message: legacy.atPeriodEnd
            ? 'Your legacy Paddle subscription is scheduled to stop renewing at the end of the current billing period.'
            : 'Your legacy Paddle subscription has been cancelled.',
          data: {
            provider: 'paddle-legacy',
            atPeriodEnd: legacy.atPeriodEnd,
            effectiveAt: legacy.effectiveAt || null,
          },
        });
      }
    }

    if (!isPolarConfigured()) {
      return NextResponse.json({ ok: false, error: 'Polar billing is not configured yet.' }, { status: 503 });
    }

    const url = await createPolarCustomerPortalSession(userId);
    return NextResponse.json({
      ok: true,
      message: 'Opening your Polar billing portal.',
      data: { provider: 'polar', url },
    });
  } catch (error) {
    console.error('Subscription billing portal error:', error);
    return apiError('subscription/cancel', error);
  }
}
