import { NextResponse } from 'next/server';

/**
 * Paddle checkout has been retired for new BlogPilot subscriptions.
 * The legacy Paddle webhook remains available only to reconcile existing
 * subscriptions and historical transactions during the provider migration.
 */
export async function POST() {
  return NextResponse.json({
    ok: false,
    error: 'Paddle checkout is no longer available. Please use Polar billing.',
    code: 'payment_provider_retired',
  }, { status: 410 });
}
