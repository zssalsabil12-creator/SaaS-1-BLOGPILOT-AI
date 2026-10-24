/**
 * Autopilot site policy (Phase 9).
 *
 * Single source of truth for what the autopilot may do for a site.
 * Storage reuses ConnectedSite.automationLevel + agentPermissions JSON —
 * no new tables, no second settings system.
 *
 * Level mapping (extends the existing 3-state automation level):
 *   assist              → L0 manual
 *   review              → L1 assisted
 *   autopilot           → L2 smart
 *   autopilot + growth:true → L3 growth (explicit continuous opt-in)
 *
 * Everything below is optional in agentPermissions and falls back to safe
 * centralized defaults. Unknown keys are ignored, never trusted.
 */

import { z } from 'zod';
import prisma from '@/lib/prisma';
import type { AutopilotLevel, GrowthCategory } from '@/lib/growth/types';
import { ALL_ACTIONS, type AutopilotActionKind } from './risk';

const CATEGORIES: GrowthCategory[] = [
  'seo', 'content', 'monetization', 'competitor', 'ai-visibility', 'technical', 'recovery',
];

const permissionsSchema = z.object({
  // Legacy per-action overrides (agent-runner): read, never written here.
  internalLinks: z.enum(['auto', 'ask']).optional(),
  brokenAffiliates: z.enum(['auto', 'ask']).optional(),
  metadata: z.enum(['auto', 'ask']).optional(),
  // Phase 9 extensions:
  growth: z.boolean().optional(),
  allowCategories: z.array(z.string()).optional(),
  blockedActions: z.array(z.string()).optional(),
  autoActions: z.array(z.string()).optional(),
  requireApproval: z.array(z.string()).optional(),
  dailyActionLimit: z.number().int().min(0).max(200).optional(),
  maxActionsPerRun: z.number().int().min(1).max(50).optional(),
  maxContentModsPerRun: z.number().int().min(0).max(20).optional(),
  maxPublishesPerRun: z.number().int().min(0).max(10).optional(),
  maxAiCallsPerRun: z.number().int().min(0).max(50).optional(),
  maxExternalCallsPerRun: z.number().int().min(0).max(200).optional(),
  quietHours: z.object({
    start: z.string().regex(/^\d{2}:\d{2}$/),
    end: z.string().regex(/^\d{2}:\d{2}$/),
  }).optional(),
  paused: z.boolean().optional(),
  pauseReason: z.string().max(200).optional(),
}).catchall(z.unknown());

export const DEFAULTS = {
  allowCategories: CATEGORIES,
  dailyActionLimit: 10,
  maxActionsPerRun: 5,
  maxContentModsPerRun: 3,
  maxPublishesPerRun: 0, // Phase 9: publish never auto-executes.
  maxAiCallsPerRun: 5,
  maxExternalCallsPerRun: 20,
  cooldownDaysSameAction: 7,
  evidenceStaleDays: 14,
  circuitBreakerFailures: 3,
  lockTtlMinutes: 30,
} as const;

export interface AutopilotSitePolicy {
  siteId: string;
  siteName: string;
  level: AutopilotLevel;
  mode: 'manual' | 'assisted' | 'smart' | 'growth';
  paused: boolean;
  pauseReason: string | null;
  allowCategories: GrowthCategory[];
  blockedActions: AutopilotActionKind[];
  autoActions: AutopilotActionKind[];
  requireApproval: AutopilotActionKind[];
  dailyActionLimit: number;
  maxActionsPerRun: number;
  maxContentModsPerRun: number;
  maxPublishesPerRun: number;
  maxAiCallsPerRun: number;
  maxExternalCallsPerRun: number;
  quietHours: { start: string; end: string } | null;
}

function asActionList(raw: unknown): AutopilotActionKind[] {
  if (!Array.isArray(raw)) return [];
  const set = new Set(ALL_ACTIONS);
  return raw.filter((a): a is AutopilotActionKind => typeof a === 'string' && set.has(a as AutopilotActionKind));
}

export async function resolveSitePolicy(
  userId: string,
  siteId: string,
): Promise<AutopilotSitePolicy | null> {
  const site = await prisma.connectedSite.findFirst({
    where: { id: siteId, userId },
    select: { id: true, name: true, automationLevel: true, agentPermissions: true },
  });
  if (!site) return null;

  const parsed = permissionsSchema.safeParse(site.agentPermissions ?? {});
  const perms = parsed.success ? parsed.data : {};

  const growth = perms.growth === true;
  const level: AutopilotLevel =
    site.automationLevel === 'assist' ? 0
    : site.automationLevel === 'autopilot' ? (growth ? 3 : 2)
    : 1; // 'review' + unknown → assisted (safe default)

  const allowCategories = Array.isArray(perms.allowCategories) && perms.allowCategories.length > 0
    ? (perms.allowCategories.filter((c): c is GrowthCategory => (CATEGORIES as string[]).includes(c)))
    : [...DEFAULTS.allowCategories];

  return {
    siteId: site.id,
    siteName: site.name,
    level,
    mode: level === 0 ? 'manual' : level === 1 ? 'assisted' : level === 2 ? 'smart' : 'growth',
    paused: perms.paused === true,
    pauseReason: typeof perms.pauseReason === 'string' ? perms.pauseReason : null,
    allowCategories,
    blockedActions: asActionList(perms.blockedActions),
    autoActions: asActionList(perms.autoActions),
    requireApproval: asActionList(perms.requireApproval),
    dailyActionLimit: perms.dailyActionLimit ?? DEFAULTS.dailyActionLimit,
    maxActionsPerRun: perms.maxActionsPerRun ?? DEFAULTS.maxActionsPerRun,
    maxContentModsPerRun: perms.maxContentModsPerRun ?? DEFAULTS.maxContentModsPerRun,
    maxPublishesPerRun: Math.min(perms.maxPublishesPerRun ?? DEFAULTS.maxPublishesPerRun, 0), // Hard 0 in Phase 9.
    maxAiCallsPerRun: perms.maxAiCallsPerRun ?? DEFAULTS.maxAiCallsPerRun,
    maxExternalCallsPerRun: perms.maxExternalCallsPerRun ?? DEFAULTS.maxExternalCallsPerRun,
    quietHours: perms.quietHours ?? null,
  };
}

/** True when `now` falls inside the site's quiet window (execution pauses). */
export function isQuietNow(
  quietHours: { start: string; end: string } | null,
  now: Date = new Date(),
): boolean {
  if (!quietHours) return false;
  const toMin = (s: string) => {
    const [h, m] = s.split(':').map(Number);
    return h * 60 + m;
  };
  const cur = now.getHours() * 60 + now.getMinutes();
  const start = toMin(quietHours.start);
  const end = toMin(quietHours.end);
  if (start === end) return false;
  return start < end ? cur >= start && cur < end : cur >= start || cur < end;
}

/** Auto-executed (non-approval) autopilot actions for this site today (UTC). */
export async function countAutoActionsToday(userId: string, siteId: string): Promise<number> {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  return prisma.agentActivity.count({
    where: {
      userId,
      siteId,
      createdAt: { gte: start },
      action: { startsWith: 'autopilot-exec:' },
      status: { in: ['success', 'partial', 'failed', 'running'] },
    },
  });
}

/**
 * Consecutive recent execution failures for the site (circuit-breaker input).
 * Computed from history — never stored — so it resets naturally on success.
 */
export async function consecutiveFailures(userId: string, siteId: string, limit = 10): Promise<number> {
  const rows = await prisma.agentActivity.findMany({
    where: { userId, siteId, action: { startsWith: 'autopilot-exec:' } },
    orderBy: { createdAt: 'desc' },
    take: limit,
    select: { status: true },
  });
  let n = 0;
  for (const r of rows) {
    if (r.status === 'failed') n++;
    else if (r.status === 'success' || r.status === 'partial') break;
    // 'running'/'blocked'/'cancelled' neither trip nor reset the breaker.
  }
  return n;
}

export async function setPaused(
  userId: string,
  siteId: string,
  paused: boolean,
  reason: string | null,
): Promise<void> {
  const site = await prisma.connectedSite.findFirst({
    where: { id: siteId, userId },
    select: { id: true, agentPermissions: true },
  });
  if (!site) throw Object.assign(new Error('Site not found'), { statusCode: 404 });
  const current = (site.agentPermissions ?? {}) as Record<string, unknown>;
  await prisma.connectedSite.update({
    where: { id: site.id },
    data: { agentPermissions: { ...current, paused, pauseReason: reason } },
  });
}
