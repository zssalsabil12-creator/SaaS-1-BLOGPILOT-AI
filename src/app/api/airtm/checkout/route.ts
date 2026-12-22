import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { getPlanConfig } from '@/lib/billing';
import { buildAirtmUrl, getAirtmConfig } from '@/lib/airtm';
import { apiError } from '@/lib/api-error';

const checkoutSchema = z.object({
  plan: z.enum(['starter', 'pro', 'agency']),
});

export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`airtm-checkout:${userId}`, RATE_LIMITS.auth);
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

  const { plan } = parsed.data;

  try {
    if (getAirtmConfig().enabled) {
      const url = buildAirtmUrl({
        orderId: `${userId}:${plan}:${Date.now()}`,
        amount: getPlanConfig(plan).priceMonthly,
        description: `BlogPilot ${getPlanConfig(plan).name} Plan`,
      });
      return NextResponse.json({ ok: true, data: { provider: 'airtm', url, demo: false } });
    }

    return NextResponse.json({ ok: false, error: 'Payment provider not configured' }, { status: 503 });
  } catch (error) {
    console.error('Airtm checkout error:', error);
    return apiError('airtm/checkout', error);
  }
}