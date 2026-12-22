import { NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/auth';
import { cancelSubscription } from '@/lib/billing';
import { cancelPaddleSubscriptionForUser } from '@/lib/paddle';
import { apiError } from '@/lib/api-error';

export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const paddle = await cancelPaddleSubscriptionForUser(userId);
    if (paddle.paddleSubscription) {
      return NextResponse.json({
        ok: true,
        message: paddle.atPeriodEnd
          ? 'Your Paddle subscription is scheduled to cancel at the end of the current billing period.'
          : 'Your Paddle subscription has been cancelled.',
        data: { effectiveAt: paddle.effectiveAt || null, atPeriodEnd: paddle.atPeriodEnd },
      });
    }

    await cancelSubscription(userId);
    return NextResponse.json({ ok: true, message: 'Subscription cancelled.' });
  } catch (err) {
    return apiError('subscription/cancel', err);
  }
}
