import { NextResponse } from 'next/server';
import { PLANS } from '@/lib/billing';
import { isPaddleConfigured } from '@/lib/paddle';

export async function GET() {
  return NextResponse.json({
    ok: true,
    data: {
      plans: PLANS,
      providers: {
        paddle: { enabled: isPaddleConfigured() },
      },
    },
  });
}