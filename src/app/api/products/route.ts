import { NextResponse } from 'next/server';
import { PLANS } from '@/lib/billing';
import { isPolarConfigured } from '@/lib/polar';

export async function GET() {
  return NextResponse.json({
    ok: true,
    data: {
      plans: PLANS,
      providers: {
        polar: { enabled: isPolarConfigured() },
      },
    },
  });
}