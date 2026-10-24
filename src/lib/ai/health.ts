/**
 * Self-healing provider health layer (provider-agnostic).
 *
 * Keeps AI generation functional with ZERO manual key-renewal steps and ZERO
 * manual provider-toppling:
 *
 *   1. Failover — a provider recently detected as down (invalid, quota, timeout,
 *      unreachable) is skipped by the NEXT request, which goes straight to a
 *      healthy provider.
 *   2. Recovery — results are cached with bounded TTLs. When a down provider's
 *      cooldown expires, the next request probes it again automatically and, if
 *      it recovered, routes back to it. No restart, no redeploy.
 *   3. Outcome-driven — every successful generation refreshes the provider's
 *      health to `configured`; hard failures flip it to a cooldown so we never
 *      burn timeouts on a dead provider.
 *
 * The store is in-memory per VM instance (fine for serverless; each warm
 * function keeps its own copy and still fails over). /api/health/ai refreshes
 * the copy on demand.
 */

import type { ProviderId, ProviderStatus } from '@/lib/ai/types';

interface HealthEntry {
  status: ProviderStatus;
  checkedAt: number;
  nextRecheckAt: number;
}

const OK_TTL_MS = (Number(process.env.AI_HEALTH_OK_TTL_SEC) || 300) * 1000;
const BAD_TTL_MS = (Number(process.env.AI_HEALTH_BAD_TTL_SEC) || 600) * 1000;

const memory = new Map<ProviderId, HealthEntry>();

/** Non-blocking read; returns null when unknown or stale (unprobed). */
export function getHealth(provider: ProviderId): ProviderStatus | null {
  const e = memory.get(provider);
  if (!e) return null;
  if (Date.now() > e.nextRecheckAt) return null;
  return e.status;
}

export function setHealth(provider: ProviderId, status: ProviderStatus): void {
  const now = Date.now();
  memory.set(provider, {
    status,
    checkedAt: now,
    nextRecheckAt: now + (status === 'configured' ? OK_TTL_MS : BAD_TTL_MS),
  });
}

/** Outcome-driven update: ok = configured, else a cooldown. */
export function recordOutcome(provider: ProviderId, ok: boolean): void {
  setHealth(provider, ok ? 'configured' : 'temporarily_unavailable');
}

export function isDown(provider: ProviderId): boolean {
  const status = getHealth(provider);
  return status === 'invalid' || status === 'temporarily_unavailable';
}
