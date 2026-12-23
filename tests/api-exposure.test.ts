import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Phase 13 §42–43: every /api route must show its protection. Direct auth,
// agency scope helpers (which authenticate internally), webhook signature
// verification, or cron secret — or an explicit PUBLIC marker below.

const PUBLIC_BY_DESIGN = new Set([
  // Marketing / anonymous acquisition surface (rate-limited per route).
  'src/app/api/free-tools',
  'src/app/api/aff/[linkId]',
  // Auth entry points (own rate limits + abuse tests).
  'src/app/api/auth/login',
  'src/app/api/auth/signup',
  'src/app/api/auth/logout',
  'src/app/api/auth/me',
  'src/app/api/auth/google',
  'src/app/api/google/auth/url',
  'src/app/api/google/auth/callback',
  // Provider webhooks/callbacks (signature-verified, idempotent).
  'src/app/api/stripe/webhook',
  'src/app/api/paddle/webhook',
  'src/app/api/polar/webhook',
  // Retired Paddle checkout returns 410 and performs no privileged operation.
  'src/app/api/paddle/checkout',
  'src/app/api/paypal/webhook',
  'src/app/api/payeer/callback',
  'src/app/api/airtm/webhook',
  // Presence-only config/health (no secrets, no user data).
  'src/app/api/stripe/config',
  'src/app/api/paypal/config',
  'src/app/api/payeer/config',
  'src/app/api/airtm/config',
  'src/app/api/google/config',
  'src/app/api/health',
  'src/app/api',
  // Public pricing catalog (plans + provider enabled flags only).
  'src/app/api/products',
]);

const AUTH_MARKERS = [
  'getCurrentUserId',
  'getCurrentUser',
  'requireAdmin',
  'getAuthenticatedUserId',
  'authorizeSite',
  'authorizeArticle',
  'authorizeOpportunity',
  'CRON_SECRET',
  'verifyStripeWebhook',
  'verifyPaddleWebhook',
  'verifyPolarWebhook',
  'verifyPayPalWebhook',
  'verifyPayeerCallback',
  'verifyAirtmCallback',
  'verifyStateSig',
  'constructEvent',
];

function routeFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...routeFiles(full));
    else if (entry === 'route.ts') out.push(full);
  }
  return out;
}

describe('api exposure audit', () => {
  it('every route is protected or explicitly public-by-design', () => {
    const root = join(process.cwd(), 'src', 'app', 'api');
    const files = routeFiles(root);
    expect(files.length).toBeGreaterThan(50);
    const unprotected: string[] = [];
    for (const file of files) {
      const rel = file
        .replace(process.cwd(), '')
        .replace(/\\/g, '/')
        .replace(/^\//, '');
      const dir = rel.replace(/\/route\.ts$/, '');
      // Exact match for the API index; prefix match for real subtrees
      // (prefix-matching the index itself would whitelist everything).
      const publicByDesign = [...PUBLIC_BY_DESIGN].some(
        (p) => dir === p || (p !== 'src/app/api' && dir.startsWith(p + '/')),
      );
      if (publicByDesign) continue;
      const content = readFileSync(file, 'utf8');
      if (!AUTH_MARKERS.some((m) => content.includes(m))) {
        unprotected.push(dir);
      }
    }
    expect(unprotected).toEqual([]);
  });
});
