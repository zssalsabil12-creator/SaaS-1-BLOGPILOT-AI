import { createHmac, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import prisma from '@/lib/prisma';
import { APP_URL } from '@/lib/env';
import { getPlanConfig, isValidPlanId, type PlanId } from '@/lib/billing';
import { allocatePlanCreditsOnce, claimEvent, releaseEvent } from '@/lib/credits';
import { recordRefundReview } from '@/lib/billing-refunds';

type JsonObject = Record<string, unknown>;

const PLAN_IDS: readonly Exclude<PlanId, 'free'>[] = ['starter', 'pro', 'agency'];
const POLAR_API_VERSION = process.env.POLAR_API_VERSION?.trim() || '2026-10';

function asObject(value: unknown): JsonObject | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as JsonObject
    : null;
}

function stringValue(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function objectString(object: JsonObject | null, key: string): string | null {
  return object ? stringValue(object[key]) : null;
}

function nestedString(object: JsonObject, parent: string, key: string): string | null {
  return objectString(asObject(object[parent]), key);
}

function booleanValue(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

function polarEnvironment(): 'production' | 'sandbox' {
  const value = process.env.POLAR_ENV?.trim().toLowerCase() || 'production';
  if (value !== 'production' && value !== 'sandbox') {
    throw new Error('POLAR_ENV must be either "production" or "sandbox".');
  }
  return value;
}

function polarApiBase(): string {
  return polarEnvironment() === 'sandbox'
    ? 'https://sandbox-api.polar.sh'
    : 'https://api.polar.sh';
}

export function isPolarConfigured(): boolean {
  try {
    return Boolean(process.env.POLAR_ACCESS_TOKEN?.trim()) && Boolean(polarApiBase());
  } catch {
    return false;
  }
}

export function isPolarWebhookConfigured(): boolean {
  return Boolean(process.env.POLAR_WEBHOOK_SECRET?.trim());
}

export function getPolarProductId(planId: string): string | null {
  if (!isValidPlanId(planId) || planId === 'free') return null;
  return stringValue(process.env[`POLAR_PRODUCT_ID_${planId.toUpperCase()}`]);
}

function getPlanByPolarProductId(productId: string | null): Exclude<PlanId, 'free'> | null {
  if (!productId) return null;
  for (const planId of PLAN_IDS) {
    if (getPolarProductId(planId) === productId) return planId;
  }
  return null;
}

async function polarPost(path: string, payload: JsonObject): Promise<JsonObject> {
  const token = process.env.POLAR_ACCESS_TOKEN?.trim();
  if (!token) throw new Error('POLAR_ACCESS_TOKEN is not configured.');

  const response = await fetch(`${polarApiBase()}/v1/${path}/`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'Polar-Version': POLAR_API_VERSION,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20_000),
  });

  const result: unknown = await response.json().catch(() => null);
  const body = asObject(result);
  if (!response.ok) {
    const message =
      objectString(body, 'detail') ||
      objectString(body, 'message') ||
      objectString(body, 'error') ||
      `HTTP ${response.status}`;
    throw new Error(`Polar API request failed: ${message}`);
  }
  if (!body) throw new Error('Polar returned an invalid response.');
  return body;
}

export async function createPolarCheckout(params: {
  userId: string;
  email?: string | null;
  planId: string;
  customerIpAddress?: string | null;
}): Promise<string> {
  const productId = getPolarProductId(params.planId);
  if (!productId) {
    throw new Error(
      `The Polar product for the ${params.planId} plan is missing. Configure POLAR_PRODUCT_ID_${params.planId.toUpperCase()} in Netlify.`,
    );
  }

  const checkout = await polarPost('checkouts', {
    products: [productId],
    external_customer_id: params.userId,
    ...(params.email ? { customer_email: params.email } : {}),
    ...(params.customerIpAddress && isIP(params.customerIpAddress)
      ? { customer_ip_address: params.customerIpAddress }
      : {}),
    metadata: { userId: params.userId, planId: params.planId },
    success_url: `${APP_URL}/dashboard?tab=billing&payment=success&checkout_id={CHECKOUT_ID}`,
    return_url: `${APP_URL}/dashboard?tab=billing&payment=cancelled`,
    allow_discount_codes: true,
  });

  const url = objectString(checkout, 'url');
  if (!url || !url.startsWith('https://')) {
    throw new Error('Polar did not return a valid secure checkout URL.');
  }
  return url;
}

export async function createPolarCustomerPortalSession(userId: string): Promise<string> {
  const session = await polarPost('customer-sessions', {
    external_customer_id: userId,
    return_url: `${APP_URL}/dashboard?tab=billing&provider=polar`,
  });

  const url = objectString(session, 'customer_portal_url');
  if (!url || !url.startsWith('https://')) {
    throw new Error('Polar did not return a valid customer portal URL.');
  }
  return url;
}

function signaturesMatch(expected: string, supplied: string): boolean {
  const expectedBuffer = Buffer.from(expected, 'utf8');
  const suppliedBuffer = Buffer.from(supplied, 'utf8');
  return expectedBuffer.length === suppliedBuffer.length &&
    timingSafeEqual(expectedBuffer, suppliedBuffer);
}

/**
 * Verifies Polar's raw webhook payload. New webhook secrets use Standard
 * Webhooks key decoding; the legacy Polar key is also tried for compatibility.
 */
export function verifyPolarWebhook(
  rawBody: string,
  headers: Headers,
  secret = process.env.POLAR_WEBHOOK_SECRET?.trim() || '',
): boolean {
  if (!secret) return false;

  const webhookId = headers.get('webhook-id');
  const timestamp = headers.get('webhook-timestamp');
  const signatureHeader = headers.get('webhook-signature');
  if (!webhookId || !timestamp || !signatureHeader) return false;

  const timestampSeconds = Number(timestamp);
  if (!Number.isFinite(timestampSeconds) ||
      Math.abs(Date.now() / 1000 - timestampSeconds) > 300) {
    return false;
  }

  const signedContent = `${webhookId}.${timestamp}.${rawBody}`;
  const signatureTokens = signatureHeader
    .trim()
    .split(/\s+/)
    .map((token) => {
      const separator = token.indexOf(',');
      return separator > 0
        ? { version: token.slice(0, separator), signature: token.slice(separator + 1) }
        : null;
    })
    .filter((token): token is { version: string; signature: string } => token !== null && token.version === 'v1');

  if (signatureTokens.length === 0) return false;

  const keys = secret.startsWith('whsec_')
    ? [Buffer.from(secret.slice('whsec_'.length), 'base64'), Buffer.from(secret, 'utf8')]
    : [Buffer.from(secret, 'utf8')];

  return signatureTokens.some(({ signature }) =>
    keys.some((key) => {
      const expected = createHmac('sha256', key).update(signedContent, 'utf8').digest('base64');
      return signaturesMatch(expected, signature);
    }),
  );
}

export interface PolarWebhookEvent {
  type: string;
  timestamp?: string;
  data: JsonObject;
}

function eventUserId(data: JsonObject): string | null {
  const externalId = nestedString(data, 'customer', 'external_id');
  const metadataUserId = objectString(asObject(data.metadata), 'userId');
  if (externalId && metadataUserId && externalId !== metadataUserId) {
    throw new Error('Polar customer external ID does not match checkout metadata.');
  }
  return externalId || metadataUserId;
}

function eventProductId(data: JsonObject): string | null {
  const direct = objectString(data, 'product_id');
  if (direct) return direct;

  const product = objectString(asObject(data.product), 'id');
  if (product) return product;

  const items = Array.isArray(data.items) ? data.items : [];
  const firstItem = asObject(items[0]);
  return objectString(firstItem, 'product_id') ||
    objectString(asObject(firstItem?.product), 'id');
}

async function eventPlanId(data: JsonObject, userId: string): Promise<Exclude<PlanId, 'free'> | null> {
  // The current product is authoritative. Checkout metadata can retain the
  // original plan after a customer changes products in the Polar Portal.
  const productPlan = getPlanByPolarProductId(eventProductId(data));
  if (productPlan) return productPlan;

  const metadataPlan = objectString(asObject(data.metadata), 'planId');
  if (metadataPlan) {
    if (!isValidPlanId(metadataPlan) || metadataPlan === 'free') {
      throw new Error('Polar checkout metadata contains an unknown BlogPilot plan.');
    }
    return metadataPlan as Exclude<PlanId, 'free'>;
  }

  const existing = await prisma.subscription.findUnique({
    where: { userId },
    select: { plan: true },
  });
  return existing?.plan && isValidPlanId(existing.plan) && existing.plan !== 'free'
    ? existing.plan as Exclude<PlanId, 'free'>
    : null;
}

function dateValue(value: unknown): Date | null {
  if (typeof value !== 'string' || !value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function normalizedSubscriptionStatus(
  rawStatus: string | null,
  eventType: string,
  cancelAtPeriodEnd: boolean,
): string {
  if (eventType === 'subscription.revoked') return 'cancelled';
  if (eventType === 'subscription.paused') return 'paused';
  if (eventType === 'subscription.past_due') return 'past_due';
  if (
    eventType === 'subscription.active' ||
    eventType === 'subscription.uncanceled' ||
    eventType === 'subscription.resumed'
  ) return 'active';

  const status = rawStatus?.toLowerCase() || 'incomplete';
  if (status === 'canceled' || status === 'cancelled') {
    return cancelAtPeriodEnd ? 'active' : 'cancelled';
  }
  return status;
}

async function syncPolarSubscription(
  data: JsonObject,
  eventType: string,
  eventTimestamp?: string,
  forcedUserId?: string,
): Promise<void> {
  const userId = forcedUserId || eventUserId(data);
  if (!userId) throw new Error(`Polar ${eventType} event is missing the customer external ID.`);

  const planId = await eventPlanId(data, userId);
  if (!planId) throw new Error(`Polar ${eventType} event could not be mapped to a BlogPilot plan.`);

  const cancelAtPeriodEndValue = booleanValue(data.cancel_at_period_end);
  const cancelAtPeriodEnd = cancelAtPeriodEndValue ?? false;
  const rawStatus = objectString(data, 'status');
  const status = normalizedSubscriptionStatus(rawStatus, eventType, cancelAtPeriodEnd);
  const periodEnd = dateValue(data.current_period_end);
  const existing = await prisma.subscription.findUnique({
    where: { userId },
    select: { status: true, updatedAt: true },
  });
  const eventOccurredAt = dateValue(eventTimestamp);

  // Polar does not guarantee delivery order. Persist the event's occurrence
  // timestamp (rather than receipt time) so a delayed older event cannot
  // resurrect a revoked subscription or overwrite a newer plan state.
  if (
    eventOccurredAt &&
    existing?.updatedAt &&
    existing.updatedAt.getTime() >= eventOccurredAt.getTime()
  ) {
    return;
  }

  // A delayed initial "created" event can arrive after the successful
  // "active" event. Never let its incomplete status downgrade an active plan.
  if (
    eventType === 'subscription.created' &&
    existing?.status === 'active' &&
    ['incomplete', 'incomplete_expired', 'past_due', 'unpaid'].includes(status)
  ) {
    return;
  }

  await prisma.subscription.upsert({
    where: { userId },
    create: {
      userId,
      plan: planId,
      status,
      cancelAtPeriodEnd,
      ...(periodEnd ? { currentPeriodEnd: periodEnd } : {}),
      ...(eventOccurredAt ? { updatedAt: eventOccurredAt } : {}),
    },
    update: {
      plan: planId,
      status,
      ...(cancelAtPeriodEndValue !== null ? { cancelAtPeriodEnd } : {}),
      ...(periodEnd ? { currentPeriodEnd: periodEnd } : {}),
      ...(eventOccurredAt ? { updatedAt: eventOccurredAt } : {}),
    },
  });
}

async function handlePaidOrder(data: JsonObject): Promise<void> {
  const orderId = objectString(data, 'id');
  if (!orderId) throw new Error('Polar order.paid event is missing its order ID.');

  const userId = eventUserId(data);
  if (!userId) throw new Error(`Polar order ${orderId} is missing the customer external ID.`);

  const planId = await eventPlanId(data, userId);
  if (!planId) throw new Error(`Polar order ${orderId} could not be mapped to a BlogPilot plan.`);

  const billingReason = objectString(data, 'billing_reason');
  if (billingReason !== 'subscription_update' && billingReason !== 'subscription_meter_cycle') {
    const plan = getPlanConfig(planId);
    await allocatePlanCreditsOnce({
      idempotencyKey: `polar:order:${orderId}`,
      eventType: 'polar.order.paid',
      userId,
      amount: plan.creditsPerMonth,
      reason: 'plan_purchase',
      description: `Polar paid ${billingReason || 'billing'} order: ${plan.name} plan (${plan.creditsPerMonth} credits)`,
    });
  }

  // Subscription access is synchronized by subscription.active/updated/
  // revoked events, not by an order that might be delivered out of order.
}

async function handleRefundedOrder(data: JsonObject, deliveryId: string): Promise<void> {
  const orderId = objectString(data, 'id');
  if (!orderId) throw new Error('Polar order.refunded event is missing its order ID.');

  const userId = eventUserId(data);
  const refundStatus = objectString(data, 'status') || 'refunded';
  await recordRefundReview({
    provider: 'polar',
    // order.refunded is emitted for both full and partial refunds; key each
    // unique delivery so later partial refunds on the same order are retained.
    externalId: `polar:refund-delivery:${deliveryId}`,
    userId,
    status: 'pending',
    note: `Polar reported an order refund for order ${orderId} (status: ${refundStatus}). Review the refund and any related credit adjustment.`,
  });
}

export async function handlePolarEvent(
  event: PolarWebhookEvent,
  deliveryId: string,
): Promise<void> {
  const eventKey = `polar:event:${deliveryId}`;
  const claimed = await claimEvent(eventKey, event.type);
  if (!claimed) return;

  try {
    switch (event.type) {
      case 'order.paid':
        await handlePaidOrder(event.data);
        break;
      case 'order.refunded':
        await handleRefundedOrder(event.data, deliveryId);
        break;
      case 'subscription.created':
      case 'subscription.active':
      case 'subscription.updated':
      case 'subscription.canceled':
      case 'subscription.uncanceled':
      case 'subscription.cycled':
      case 'subscription.revoked':
      case 'subscription.past_due':
      case 'subscription.paused':
      case 'subscription.resumed':
        await syncPolarSubscription(event.data, event.type, event.timestamp);
        break;
      default:
        // Unknown or intentionally unselected event types are acknowledged.
        break;
    }
  } catch (error) {
    await releaseEvent(eventKey);
    throw error;
  }
}
