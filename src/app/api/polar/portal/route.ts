import { NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { createPolarCustomerPortalSession, isPolarConfigured } from '@/lib/polar';
import { apiError } from '@/lib/api-error';

export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }

  const rateLimit = await checkRateLimit(`polar-portal:${userId}`, RATE_LIMITS.auth);
  if (!rateLimit.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }

  if (!isPolarConfigured()) {
    return NextResponse.json({ ok: false, error: 'Polar billing is not configured yet.' }, { status: 503 });
  }

  try {
    const url = await createPolarCustomerPortalSession(userId);
    return NextResponse.json({ ok: true, data: { provider: 'polar', url } });
  } catch (error) {
    console.error('Polar customer portal error:', error);
    return apiError('polar/portal', error);
  }
}
