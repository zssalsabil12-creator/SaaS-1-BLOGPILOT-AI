/**
 * Unified integration-health layer.
 *
 * Reports a coarse lifecycle status per integration so UIs and ops can tell at
 * a glance where a service stands:
 *
 *   configured                — secret/service present in the environment
 *   connected                 — a user/account-bound grant is stored (where applicable)
 *   healthy                   — the service answered a real (cached) check successfully
 *   degraded                  — partial failure (e.g. refresh succeeded but scope is short)
 *   unavailable               — present but unreachable / erroring
 *   requires_reauthorization  — stored grant is stale/revoked and must be redone
 *   not_configured            — nothing configured for this integration
 *
 * Rules:
 *   - Cheap on the hot path. Health checks that call the network are gated
 *     behind the existing rate-limited / cached AI health layer; DB-backed
 *     checks are single-row reads.
 *   - NEVER returns real credentials, key material, token values, or raw
 *     provider error strings.
 *   - NEVER invents a result: an integration that cannot be confirmed healthy
 *     is reported as `configured`/`not_configured`, not `healthy`.
 */

import prisma from '@/lib/prisma';
import { isAiConfigured } from '@/lib/ai/orchestrator';
import { getAiHealthOverview } from '@/lib/ai-health';
import { isPageSpeedConfigured } from '@/lib/pagespeed';

export type IntegrationStatus =
  | 'configured'
  | 'connected'
  | 'healthy'
  | 'degraded'
  | 'unavailable'
  | 'requires_reauthorization'
  | 'not_configured';

export interface IntegrationHealth {
  id: string;
  label: string;
  status: IntegrationStatus;
  /** Short, non-sensitive human detail. */
  detail: string;
}

const STRIPE_CONFIGURED = () => !!(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PUBLISHABLE_KEY);

async function googleHealthFor(userId: string): Promise<IntegrationHealth> {
  const token = await prisma.googleToken.findFirst({
    where: { userId, isActive: true },
    orderBy: { createdAt: 'desc' },
    select: { status: true, services: true, scope: true },
  });

  if (!token) {
    return { id: 'google', label: 'Google Account (Sign-in + Search Console)', status: 'not_configured', detail: 'No Google account connected' };
  }
  if (token.status === 'expired') {
    return { id: 'google', label: 'Google Account', status: 'requires_reauthorization', detail: 'The stored grant expired — reconnect to continue' };
  }
  const hasGsc = (token.services || '').includes('searchconsole') || (token.scope || '').includes('webmasters');
  if (!hasGsc) {
    return { id: 'google', label: 'Google Account', status: 'degraded', detail: 'Connected but this grant lacks Search Console access — reconnect with the full scope' };
  }
  return { id: 'google', label: 'Google Account + Search Console', status: 'connected', detail: 'Google connected with Search Console access' };
}

async function wordPressHealthFor(userId: string): Promise<IntegrationHealth> {
  const wp = await prisma.connectedSite.findFirst({
    where: { userId, platform: 'WordPress', isActive: true },
    select: { id: true, apiKey: true },
  });

  if (!wp) {
    return { id: 'wordpress', label: 'WordPress Publishing', status: 'not_configured', detail: 'No WordPress site connected' };
  }
  if (!wp.apiKey) {
    return { id: 'wordpress', label: 'WordPress Publishing', status: 'degraded', detail: 'Site connected but no application password stored' };
  }
  return { id: 'wordpress', label: 'WordPress Publishing', status: 'connected', detail: 'WordPress connection stored' };
}

/**
 * Aggregate health for the authenticated user.
 *
 * `withNetwork` toggles whether AI provider probes run (they cost outbound
 * requests; keep the hot path off by default). PageSpeed/Stripe are
 * environment-configured, not user-bound, so they do not vary per user.
 */
export async function getIntegrationHealth(
  userId: string,
  opts: { withNetwork?: boolean } = {},
): Promise<IntegrationHealth[]> {
  const result: IntegrationHealth[] = [];

  // AI — environment-configured.
  if (isAiConfigured()) {
    let aiStatus: IntegrationStatus = 'configured';
    let aiDetail = 'Default provider(s) configured.';
    if (opts.withNetwork) {
      try {
        const overview = await getAiHealthOverview();
        if (overview.overall === 'configured') {
          aiStatus = 'healthy';
          aiDetail = 'At least one provider returned a real successful health check.';
        } else if (overview.overall === 'temporarily_unavailable' || overview.overall === 'invalid') {
          aiStatus = 'unavailable';
          aiDetail = 'Configured but the provider(s) are temporarily unreachable or rejected the key.';
        }
      } catch {
        aiStatus = 'unavailable';
        aiDetail = 'Configured but the health probe failed to complete.';
      }
    }
    result.push({ id: 'ai', label: 'AI Providers', status: aiStatus, detail: aiDetail });
  } else {
    result.push({ id: 'ai', label: 'AI Providers', status: 'not_configured', detail: 'No AI provider is configured' });
  }

  // PageSpeed — environment-configured.
  result.push(
    isPageSpeedConfigured()
      ? { id: 'pagespeed', label: 'PageSpeed Insights', status: 'configured', detail: 'API key present; used on demand for real Lighthouse data' }
      : { id: 'pagespeed', label: 'PageSpeed Insights', status: 'not_configured', detail: 'No PAGESPEED_API_KEY set — tool shows no fabricated scores' },
  );

  // Stripe — environment-configured.
  result.push(
    STRIPE_CONFIGURED()
      ? { id: 'stripe', label: 'Stripe Billing', status: 'configured', detail: 'Secret + publishable keys present' }
      : { id: 'stripe', label: 'Stripe Billing', status: 'not_configured', detail: 'Stripe keys missing' },
  );

  // Google — user-bound.
  result.push(await googleHealthFor(userId));

  // WordPress — user-bound.
  result.push(await wordPressHealthFor(userId));

  return result;
}
