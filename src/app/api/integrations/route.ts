import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { configuredProviders } from '@/lib/keywords/provider';
import { getDataForSeoStatus } from '@/lib/keywords/dataforseo';
import { getServerIntegrationReadiness, isSerperConfigured } from '@/lib/integrations/environment-readiness';

export interface IntegrationStatus {
  id: string;
  category: 'search' | 'publishing' | 'payments' | 'data' | 'monetization' | 'application';
  name: string;
  connected: boolean;
  detail: string;
  lastSyncAt: string | null;
  lastError: string | null;
  setupLocation?: 'server';
}

/**
 * Integration center (Phase 11 §16–18). Only services actually supported,
 * with health from real rows. Secrets are never included — presence only.
 */
export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`integrations:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }

  const [sites, subscription, affiliateKeys, serpConfigured] = await Promise.all([
    prisma.connectedSite.findMany({
      where: { userId },
      select: {
        id: true, name: true, platform: true, isActive: true, lastSyncAt: true,
        apiKey: true, username: true, gscProperty: true,
        gscLastSyncAt: true, gscLastSyncStatus: true, gscLastError: true,
      },
      orderBy: { createdAt: 'asc' },
      take: 100,
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { subscription: { select: { plan: true, status: true } } },
    }),
    prisma.affiliateKey.findMany({
      where: { userId },
      select: { platform: true, isActive: true, status: true, updatedAt: true },
      take: 50,
    }),
    Promise.resolve(isSerperConfigured()),
  ]);

  const integrations: IntegrationStatus[] = [];

  // Search: Google Search Console (per-site property + sync health).
  const gscSites = sites.filter((s) => s.gscProperty);
  const gscErrors = sites.filter((s) => s.gscProperty && s.gscLastSyncStatus === 'error');
  const gscLast = sites
    .map((s) => s.gscLastSyncAt?.getTime() ?? null)
    .filter((t): t is number => t !== null)
    .sort((a, b) => b - a)[0] ?? null;
  integrations.push({
    id: 'gsc',
    category: 'search',
    name: 'Google Search Console',
    connected: gscSites.length > 0,
    detail: gscSites.length === 0
      ? 'No property bound — bind one per site to unlock ranking history'
      : gscErrors.length > 0
        ? `${gscErrors.length} site(s) failing — reconnect Google`
        : `${gscSites.length} propert${gscSites.length === 1 ? 'y' : 'ies'} bound`,
    lastSyncAt: gscLast ? new Date(gscLast).toISOString() : null,
    lastError: gscErrors[0]?.gscLastError?.slice(0, 200) ?? null,
  });

  // Publishing: per-site destinations (credential presence only, never values).
  const pubSites = sites.filter((s) => s.isActive);
  const missingCreds = pubSites.filter((s) => !s.apiKey && s.platform !== 'Webhook' && s.platform !== 'Custom' && s.platform !== 'Blogger');
  const pubLast = pubSites
    .map((s) => s.lastSyncAt?.getTime() ?? null)
    .filter((t): t is number => t !== null)
    .sort((a, b) => b - a)[0] ?? null;
  integrations.push({
    id: 'publishing',
    category: 'publishing',
    name: 'Publishing destinations',
    connected: pubSites.length > 0 && missingCreds.length === 0,
    detail: pubSites.length === 0
      ? 'No publishing destination connected'
      : missingCreds.length > 0
        ? `${missingCreds.map((s) => s.name).slice(0, 3).join(', ')} missing credentials`
        : `${pubSites.length} destination(s) ready (${[...new Set(pubSites.map((s) => s.platform))].join(', ')})`,
    lastSyncAt: pubLast ? new Date(pubLast).toISOString() : null,
    lastError: null,
  });

  // Payments: subscription record (provider-agnostic, no secrets).
  integrations.push({
    id: 'payments',
    category: 'payments',
    name: 'Billing',
    connected: !!subscription?.subscription,
    detail: subscription?.subscription
      ? `${subscription.subscription.plan} · ${subscription.subscription.status}`
      : 'Free plan — no payment method on file',
    lastSyncAt: null,
    lastError: null,
  });

  // Data: SERP provider (server key presence only).
  integrations.push({
    id: 'serp',
    category: 'data',
    name: 'SERP provider',
    connected: serpConfigured,
    detail: serpConfigured
      ? 'SERPER_API_KEY is present — keyword ideas and live Google SERP lookups are configured; provider availability still needs a live check.'
      : 'SERPER_API_KEY is missing — Find ideas cannot call Serper. DuckDuckGo fallback may still support selected SERP workflows.',
    setupLocation: 'server',
    lastSyncAt: null,
    lastError: null,
  });

  // Data: keyword-data provider (search volume/difficulty/CPC). Presence and
  // per-instance health only — credentials never leave the server. When
  // absent, keyword scoring keeps working on intent heuristics with an honest
  // "No provider" badge; metrics are never fabricated.
  const kwConfigured = configuredProviders();
  const kwStatus = getDataForSeoStatus();
  const kwConnected = kwConfigured.length > 0;
  integrations.push({
    id: 'keyword-data',
    category: 'data',
    name: 'Keyword data',
    connected: kwConnected,
    detail: kwConnected
      ? `${kwConfigured.map((p) => p.label).join(', ')} connected — live search volume, difficulty, CPC`
      : 'No keyword-data provider connected — keyword scoring currently uses search-intent signals only.',
    lastSyncAt: kwStatus.lastOkAt,
    lastError: kwStatus.lastErrorKind
      ? `${kwStatus.lastErrorKind} (this instance, ${kwStatus.lastErrorAt ?? 'unknown time'})`
      : null,
  });

  // Monetization: affiliate credential store (presence + status, never secrets).
  const activeKeys = affiliateKeys.filter((k) => k.isActive);
  integrations.push({
    id: 'affiliate-creds',
    category: 'monetization',
    name: 'Affiliate credentials',
    connected: activeKeys.length > 0,
    detail: affiliateKeys.length === 0
      ? 'No affiliate networks connected'
      : `${activeKeys.length}/${affiliateKeys.length} active (${[...new Set(affiliateKeys.map((k) => k.platform))].slice(0, 4).join(', ')})`,
    lastSyncAt: null,
    lastError: null,
  });

  // Server-managed launch settings. Presence is reported only; no secret
  // values are returned and configured does not mean live-tested.
  integrations.push(...getServerIntegrationReadiness());

  return NextResponse.json({
    ok: true,
    data: {
      integrations,
      sites: sites.map((s) => ({
        id: s.id, name: s.name, platform: s.platform, isActive: s.isActive,
        hasCredentials: !!(s.apiKey || s.platform === 'Webhook' || s.platform === 'Custom' || s.platform === 'Blogger'),
        gscProperty: s.gscProperty,
        gscLastSyncAt: s.gscLastSyncAt?.toISOString() ?? null,
        gscLastSyncStatus: s.gscLastSyncStatus ?? 'never',
        gscLastError: s.gscLastError?.slice(0, 200) ?? null,
        lastSyncAt: s.lastSyncAt?.toISOString() ?? null,
      })),
    },
  });
}
