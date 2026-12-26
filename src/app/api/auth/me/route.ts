import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS, getClientIp } from '@/lib/rate-limit';

export async function GET(req: Request) {
  const rl = await checkRateLimit(`me:${getClientIp(req)}`, RATE_LIMITS.sessionRead);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, user: null }, { status: 429 });
  }
  try {
    const user = await getCurrentUser(req);
    if (!user) {
      return NextResponse.json({ ok: false, user: null }, { status: 401 });
    }
    return NextResponse.json({ ok: true, user });
  } catch (error) {
    console.error('Get me error:', error);
    return NextResponse.json({ ok: false, user: null }, { status: 500 });
  }
}
