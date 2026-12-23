/**
 * Centralized plan entitlements (Phase 11 §12–13).
 *
 * Single source of truth for what a user's plan allows. All server-side —
 * the frontend never unlocks paid functionality. Subscriptions with a
 * lapsed/terminated status lose paid capabilities but keep their data.
 */

import prisma from '@/lib/prisma';
import { getPlanConfig, type PlanId } from '@/lib/billing';

export type PlanStatus = 'active' | 'trialing' | string;

const LAPSED = new Set(['cancelled', 'canceled', 'past_due', 'unpaid', 'expired', 'incomplete', 'incomplete_expired', 'trial_ended', 'paused']);

export interface EntitlementContext {
  userId: string;
  planId: PlanId;
  planName: string;
  /** Paid capabilities suspended (lapsed subscription) — data preserved. */
  suspended: boolean;
  maxSites: number;
  autoPublish: boolean;
  creditsPerMonth: number;
}

export async function entitlementFor(userId: string): Promise<EntitlementContext> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { subscription: { select: { plan: true, status: true } } },
  });
  const planId = (user?.subscription?.plan as PlanId | undefined) ?? 'free';
  const status: PlanStatus = user?.subscription?.status ?? 'active';
  const plan = getPlanConfig(planId);
  const suspended = LAPSED.has(status);
  return {
    userId,
    planId: plan.id,
    planName: plan.name,
    suspended,
    maxSites: plan.maxSites,
    // autoPublish is advisory in billing.ts — here it becomes enforced:
    // lapsed subscriptions never auto-publish.
    autoPublish: plan.autoPublish && !suspended,
    creditsPerMonth: plan.creditsPerMonth,
  };
}

export type EntitlementCheck =
  | { ok: true }
  | { ok: false; code: 'plan_limit' | 'suspended' | 'forbidden'; message: string };

/** Connect another site (maxSites, suspended). */
export async function canConnectSite(userId: string): Promise<EntitlementCheck> {
  const ent = await entitlementFor(userId);
  if (ent.suspended) {
    return { ok: false, code: 'suspended', message: 'Your subscription is no longer active. Reactivate to connect sites.' };
  }
  const count = await prisma.connectedSite.count({ where: { userId } });
  if (count >= ent.maxSites) {
    return {
      ok: false,
      code: 'plan_limit',
      message: `Your ${ent.planName} plan allows up to ${ent.maxSites} site${ent.maxSites === 1 ? '' : 's'}. Upgrade to add more.`,
    };
  }
  return { ok: true };
}

/** Use autopilot levels 2–3 (requires an active subscription). Levels 0–1 always allowed. */
export async function canUseAutopilot(userId: string, level: 0 | 1 | 2 | 3): Promise<EntitlementCheck> {
  if (level <= 1) return { ok: true };
  const ent = await entitlementFor(userId);
  if (ent.suspended) {
    return { ok: false, code: 'suspended', message: 'Autopilot levels 2–3 need an active subscription.' };
  }
  return { ok: true };
}

/** Publish (user-initiated). Publishing stays available on every plan;
 *  lapsed subscriptions are blocked until reactivated. */
export async function canPublish(userId: string): Promise<EntitlementCheck> {
  const ent = await entitlementFor(userId);
  if (ent.suspended) {
    return { ok: false, code: 'suspended', message: 'Publishing is paused while your subscription is inactive. Your content is preserved.' };
  }
  return { ok: true };
}

/** Automatic (autopilot-driven) publishing — plan flag + active subscription. */
export async function canPublishAutomatically(userId: string): Promise<EntitlementCheck> {
  const ent = await entitlementFor(userId);
  if (!ent.autoPublish) {
    return {
      ok: false,
      code: 'forbidden',
      message: `Automatic publishing needs the ${ent.suspended ? 'reactivation of your subscription' : 'Pro or Agency plan'}.`,
    };
  }
  return { ok: true };
}

/** Invite team members (agency plan, active subscription). */
export async function canInviteTeam(userId: string): Promise<EntitlementCheck> {
  const ent = await entitlementFor(userId);
  if (ent.suspended) {
    return { ok: false, code: 'suspended', message: 'Team invitations need an active subscription.' };
  }
  if (ent.planId !== 'agency' && ent.planId !== 'pro') {
    return { ok: false, code: 'plan_limit', message: 'Team workspaces need the Pro or Agency plan.' };
  }
  return { ok: true };
}

/** Agency mode: clients, white-label, client reports (agency plan). */
export async function canUseAgencyMode(userId: string): Promise<EntitlementCheck> {
  const ent = await entitlementFor(userId);
  if (ent.suspended) {
    return { ok: false, code: 'suspended', message: 'Agency mode needs an active subscription.' };
  }
  if (ent.planId !== 'agency') {
    return { ok: false, code: 'plan_limit', message: 'Agency mode (clients, white-label, client reports) needs the Agency plan.' };
  }
  return { ok: true };
}

/** Advanced reports (pro+). */
export async function canUseAdvancedReports(userId: string): Promise<EntitlementCheck> {
  const ent = await entitlementFor(userId);
  if (ent.suspended) {
    return { ok: false, code: 'suspended', message: 'Reports need an active subscription.' };
  }
  if (ent.planId !== 'agency' && ent.planId !== 'pro') {
    return { ok: false, code: 'plan_limit', message: 'Client reports need the Pro or Agency plan.' };
  }
  return { ok: true };
}
