import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyPolarWebhook } from '@/lib/polar';

function makeHeaders(rawBody: string, secret: string, options?: { timestamp?: number; key?: Buffer }) {
  const webhookId = 'evt_test_123';
  const timestamp = String(options?.timestamp ?? Math.floor(Date.now() / 1000));
  const key = options?.key ?? Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
  const signedContent = `${webhookId}.${timestamp}.${rawBody}`;
  const signature = createHmac('sha256', key).update(signedContent, 'utf8').digest('base64');

  return new Headers({
    'webhook-id': webhookId,
    'webhook-timestamp': timestamp,
    'webhook-signature': `v1,${signature}`,
  });
}

describe('Polar webhook signature verification', () => {
  const body = JSON.stringify({
    type: 'order.paid',
    timestamp: '2026-12-23T10:00:00Z',
    data: { id: 'order_test_123' },
  });

  it('accepts a valid Standard Webhooks signature', () => {
    const key = Buffer.from('polar-standard-webhook-key-for-tests');
    const secret = `whsec_${key.toString('base64')}`;
    const headers = makeHeaders(body, secret, { key });

    expect(verifyPolarWebhook(body, headers, secret)).toBe(true);
  });

  it('accepts a valid legacy Polar signature', () => {
    const secret = 'whsec_legacy-polar-test-secret';
    const headers = makeHeaders(body, secret, { key: Buffer.from(secret, 'utf8') });

    expect(verifyPolarWebhook(body, headers, secret)).toBe(true);
  });

  it('rejects a modified body', () => {
    const key = Buffer.from('polar-standard-webhook-key-for-tests');
    const secret = `whsec_${key.toString('base64')}`;
    const headers = makeHeaders(body, secret, { key });

    expect(verifyPolarWebhook(`${body} `, headers, secret)).toBe(false);
  });

  it('rejects a stale timestamp', () => {
    const key = Buffer.from('polar-standard-webhook-key-for-tests');
    const secret = `whsec_${key.toString('base64')}`;
    const staleTimestamp = Math.floor(Date.now() / 1000) - 301;
    const headers = makeHeaders(body, secret, { key, timestamp: staleTimestamp });

    expect(verifyPolarWebhook(body, headers, secret)).toBe(false);
  });

  it('rejects a signature with an unsupported version', () => {
    const key = Buffer.from('polar-standard-webhook-key-for-tests');
    const secret = `whsec_${key.toString('base64')}`;
    const headers = makeHeaders(body, secret, { key });
    headers.set('webhook-signature', headers.get('webhook-signature')!.replace('v1,', 'v2,'));

    expect(verifyPolarWebhook(body, headers, secret)).toBe(false);
  });
});
