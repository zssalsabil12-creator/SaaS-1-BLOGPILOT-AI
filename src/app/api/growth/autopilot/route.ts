import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { autopilotPolicyForSite } from '@/lib/growth/insights';

/**
 * Autopilot levels 0-3. Policy lives on ConnectedSite
 * (automationLevel + agentPermissions) — no redundant tables.
 * Publishing/deleting always require human approval.
 */

const postSchema = z.object({
  siteId: z.string().min(1).max(64),
  automationLevel: z.enum(['assist', 'review', 'autopilot']).optional(),
  permissions: z.object({
    internalLinks: z.enum(['auto', 'ask']).optional(),
    brokenAffiliates: z.enum(['auto', 'ask']).optional(),
    metadata: z.enum(['auto', 'ask']).optional(),
    // Phase 9 extensions (all optional; unknown keys rejected by strictness
    // of the merge below — only listed keys are persisted).
    growth: z.boolean().optional(),
    allowCategories: z.array(z.enum(['seo', 'content', 'monetization', 'competitor', 'ai-visibility', 'technical', 'recovery'])).optional(),
    blockedActions: z.array(z.string().max(40)).max(20).optional(),
    autoActions: z.array(z.string().max(40)).max(10).optional(),
    requireApproval: z.array(z.string().max(40)).max(20).optional(),
    dailyActionLimit: z.number().int().min(0).max(200).optional(),
    maxActionsPerRun: z.number().int().min(1).max(50).optional(),
    maxContentModsPerRun: z.number().int().min(0).max(20).optional(),
    maxAiCallsPerRun: z.number().int().min(0).max(50).optional(),
    maxExternalCallsPerRun: z.number().int().min(0).max(200).optional(),
    quietHours: z.object({
      start: z.string().regex(/^\d{2}:\d{2}$/),
      end: z.string().regex(/^\d{2}:\d{2}$/),
    }).optional(),
  }).optional(),
});

export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`autopilot:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const sites = await prisma.connectedSite.findMany({
    where: { userId },
    select: { id: true, name: true, url: true, automationLevel: true, agentPermissions: true },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  const recent = await prisma.agentActivity.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 15,
    select: { id: true, agent: true, action: true, status: true, targetLabel: true, reason: true, createdAt: true },
  });
  return NextResponse.json({
    ok: true,
    data: {
      sites: sites.map((s) => ({ ...s, policy: autopilotPolicyForSite({ automationLevel: s.automationLevel, agentPermissions: s.agentPermissions }) })),
      recentExecutions: recent,
      guardrails: 'Publishing, deleting, and redirects ALWAYS require human approval, regardless of level.',
    },
  });
}

export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`autopilot:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
  }
  const site = await prisma.connectedSite.findFirst({ where: { id: parsed.data.siteId, userId } });
  if (!site) {
    return NextResponse.json({ ok: false, error: 'Site not found' }, { status: 404 });
  }
  const current = (site.agentPermissions ?? {}) as Record<string, unknown>;
  const next = { ...current, ...(parsed.data.permissions ?? {}) };
  // Centralized entitlement: levels 2–3 need an active subscription.
  // Levels 0–1 stay available to everyone, including lapsed accounts.
  const finalAutomation = parsed.data.automationLevel ?? site.automationLevel;
  const finalGrowth = next['growth'] === true;
  const effectiveLevel: 0 | 1 | 2 | 3 =
    finalAutomation === 'assist' ? 0
    : finalAutomation === 'autopilot' ? (finalGrowth ? 3 : 2)
    : 1;
  if (effectiveLevel >= 2) {
    const { canUseAutopilot } = await import('@/lib/entitlements');
    const gate = await canUseAutopilot(userId, effectiveLevel);
    if (!gate.ok) {
      return NextResponse.json({ ok: false, error: gate.message, code: gate.code }, { status: 402 });
    }
  }
  const updated = await prisma.connectedSite.update({
    where: { id: site.id },
    data: {
      ...(parsed.data.automationLevel ? { automationLevel: parsed.data.automationLevel } : {}),
      agentPermissions: next,
    },
    select: { id: true, automationLevel: true, agentPermissions: true },
  });
  return NextResponse.json({ ok: true, data: { site: updated } });
}
