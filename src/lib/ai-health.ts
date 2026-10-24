/**
 * Self-healing provider health layer (facade).
 *
 * Exposes the provider-agnostic health overview used by GET /api/health/ai.
 * The actual cooldown/outcome memory lives in src/lib/ai/health.ts and the
 * per-provider probe logic in each adapter; this module only orchestrates a
 * fresh probe of every configured provider and aggregates a coarse "overall"
 * status without ever exposing secret material.
 *
 * Kept at this path for backward compatibility with the health route.
 */

import { getProviderConfigs } from '@/lib/ai/config';
import { setHealth, getHealth, recordOutcome as recordHealthOutcome } from '@/lib/ai/health';
import { CloudflareProvider } from '@/lib/ai/providers/cloudflare';
import { GroqProvider } from '@/lib/ai/providers/groq';
import { OpenRouterProvider } from '@/lib/ai/providers/openrouter';
import { GeminiProvider } from '@/lib/ai/providers/gemini';
import type { ProviderId, ProviderStatus } from '@/lib/ai/types';

export type ProviderName = ProviderId;
export type ProviderStatusType = ProviderStatus;

const probes: Record<ProviderId, () => Promise<ProviderStatus>> = {
  cloudflare: () => new CloudflareProvider().healthCheck(),
  groq: () => new GroqProvider().healthCheck(),
  openrouter: () => new OpenRouterProvider().healthCheck(),
  gemini: () => new GeminiProvider().healthCheck(),
};

/** Forces a fresh probe of one provider and stores the result. */
export async function probeProvider(provider: ProviderId): Promise<ProviderStatus> {
  const status = await probes[provider]();
  setHealth(provider, status);
  return status;
}

/** Non-blocking read of the last known status (null when stale/unknown). */
export function getCachedStatus(provider: ProviderId): ProviderStatus | null {
  return getHealth(provider);
}

export async function forceProbe(provider: ProviderId): Promise<ProviderStatus> {
  return probeProvider(provider);
}

/** Outcome-driven health update. */
export function recordOutcome(provider: ProviderId, ok: boolean): void {
  recordHealthOutcome(provider, ok);
}

/** Returns the live overview for the health endpoint. */
export async function getAiHealthOverview(): Promise<{
  overall: ProviderStatus;
  providers: Record<ProviderId, ProviderStatus>;
}> {
  const configs = getProviderConfigs();
  const ids: ProviderId[] = ['cloudflare', 'groq', 'openrouter', 'gemini'];

  const statuses = await Promise.all(
    configs
      .filter((c) => c.enabled)
      .map((c) => probeProvider(c.id)),
  );

  const providers = {} as Record<ProviderId, ProviderStatus>;
  for (const id of ids) {
    const cfg = configs.find((c) => c.id === id);
    providers[id] = cfg?.enabled
      ? (getHealth(id) ?? 'temporarily_unavailable')
      : 'not_configured';
  }

  const configured = ids.filter((id) => providers[id] === 'configured');
  const anyUnavailable = ids.some((id) => providers[id] === 'temporarily_unavailable' || providers[id] === 'invalid');

  const overall: ProviderStatus =
    configured.length > 0
      ? 'configured'
      : statuses.length === 0
        ? 'not_configured'
        : anyUnavailable
          ? 'temporarily_unavailable'
          : 'not_configured';

  return { overall, providers };
}
