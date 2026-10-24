/**
 * Autopilot run locking (Phase 9 §37).
 *
 * Prevents two runs for the same site from executing simultaneously using
 * the existing atomic ProcessedEvent claim (`claimEvent` — unique eventId,
 * the database arbitrates races). No new tables, no heavy queue.
 *
 * Stale locks (crashed runs) are reclaimed: a claim older than the TTL is
 * deleted and re-claimed. Two concurrent reclaimers still arbitrate through
 * the unique constraint — exactly one wins.
 */

import prisma from '@/lib/prisma';
import { claimEvent, releaseEvent } from '@/lib/credits';
import { DEFAULTS } from './policy';

export function runLockKey(siteId: string): string {
  return `autopilot-run:${siteId}`;
}

export interface LockResult {
  acquired: boolean;
  /** True when a stale claim was reclaimed (worth logging). */
  reclaimedStale: boolean;
}

export async function acquireRunLock(siteId: string, ttlMinutes: number = DEFAULTS.lockTtlMinutes): Promise<LockResult> {
  const key = runLockKey(siteId);
  if (await claimEvent(key, 'autopilot-run')) {
    return { acquired: true, reclaimedStale: false };
  }
  // Already claimed — stale?
  const existing = await prisma.processedEvent.findUnique({
    where: { eventId: key },
    select: { createdAt: true },
  });
  if (!existing) {
    // Claim vanished between calls — retry once.
    if (await claimEvent(key, 'autopilot-run')) return { acquired: true, reclaimedStale: false };
    return { acquired: false, reclaimedStale: false };
  }
  const ageMs = Date.now() - existing.createdAt.getTime();
  if (ageMs > ttlMinutes * 60_000) {
    await releaseEvent(key);
    if (await claimEvent(key, 'autopilot-run')) return { acquired: true, reclaimedStale: true };
  }
  return { acquired: false, reclaimedStale: false };
}

export async function releaseRunLock(siteId: string): Promise<void> {
  await releaseEvent(runLockKey(siteId));
}
