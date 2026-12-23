import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  handlePolarEvent,
  isPolarWebhookConfigured,
  verifyPolarWebhook,
  type PolarWebhookEvent,
} from '@/lib/polar';

export const runtime = 'nodejs';

const webhookPayloadSchema = z.object({
  type: z.string().min(1),
  timestamp: z.string().optional(),
  data: z.record(z.string(), z.unknown()),
}).passthrough();

/**
 * Public Polar webhook receiver. Verify the signature against the untouched
 * request body before parsing or processing any event.
 */
export async function POST(req: Request) {
  if (!isPolarWebhookConfigured()) {
    return NextResponse.json({ ok: false, error: 'Polar webhook secret is not configured.' }, { status: 501 });
  }

  const deliveryId = req.headers.get('webhook-id');
  const rawBody = await req.text();
  if (!deliveryId || !verifyPolarWebhook(rawBody, req.headers)) {
    return NextResponse.json({ ok: false, error: 'Invalid Polar webhook signature.' }, { status: 403 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid webhook JSON.' }, { status: 400 });
  }

  const parsed = webhookPayloadSchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid Polar webhook payload.' }, { status: 400 });
  }

  const event: PolarWebhookEvent = {
    type: parsed.data.type,
    ...(parsed.data.timestamp ? { timestamp: parsed.data.timestamp } : {}),
    data: parsed.data.data,
  };

  try {
    await handlePolarEvent(event, deliveryId);
    return NextResponse.json({ received: true }, { status: 202 });
  } catch (error) {
    console.error('Polar webhook processing failed:', error instanceof Error ? error.message : 'Unknown error');
    return NextResponse.json({ ok: false, error: 'Webhook processing failed.' }, { status: 500 });
  }
}
