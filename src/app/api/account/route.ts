import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUser, verifyPassword } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS, getClientIp } from '@/lib/rate-limit';

const bodySchema = z.object({
  // Explicit confirmation: must equal the account email (case-insensitive).
  confirmEmail: z.string().min(3).max(200),
  // Required when the account has a password (re-authentication).
  // OAuth-only accounts confirm by email match alone.
  password: z.string().max(200).optional(),
});

/**
 * Self-serve account deletion (Phase 13 §7–9).
 *
 * What happens, honestly stated in the response and the UI:
 *  - Subscription marked cancelled locally (paid capabilities suspend).
 *    Provider-side recurring billing is NOT touched — the user must also
 *    cancel at their payment provider (stated, never hidden).
 *  - Current session revoked; user row deleted → cascades articles, sites,
 *    opportunities, GSC history, competitors, monetization, revenue events,
 *    credits ledger, memberships, owned workspaces (see DATA_RETENTION.md).
 *  - Preserved: anonymous ToolEvent rows (no user link), ProcessedEvent
 *    webhook idempotency records (no user link), expired-revocation prune.
 *  - Ghost sessions (other devices) become harmless: the owner row is gone,
 *    so every tenant-scoped query returns empty and FK writes fail closed.
 *
 * Self-only by construction: there is no target id parameter, so nobody
 * can delete another account through this route.
 */
export async function DELETE(req: Request) {
  const rl = await checkRateLimit(`account-delete:${getClientIp(req)}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
  }

  const full = await prisma.user.findUnique({
    where: { id: user.id },
    select: { id: true, email: true, passwordHash: true, subscription: { select: { plan: true, status: true } } },
  });
  if (!full) {
    return NextResponse.json({ ok: false, error: 'Account not found' }, { status: 404 });
  }
  // Explicit confirmation: typed email must match.
  if (!full.email || parsed.data.confirmEmail.toLowerCase().trim() !== full.email.toLowerCase()) {
    return NextResponse.json({ ok: false, error: 'Confirmation email does not match this account' }, { status: 400 });
  }
  // Re-authentication for password accounts.
  if (full.passwordHash) {
    if (!parsed.data.password || !verifyPassword(parsed.data.password, full.passwordHash)) {
      return NextResponse.json({ ok: false, error: 'Password confirmation failed' }, { status: 403 });
    }
  }

  // Revoke the calling session first (best effort; user row deletion below
  // makes every remaining session harmless — see header comment).
  const { revokeSessionToken } = await import('@/lib/auth');
  const bearer = req.headers.get('authorization');
  const cookieToken = req.headers.get('cookie')?.match(/(?:^|;\s*)auth_session=([^;]*)/)?.[1];
  const presented = (bearer && bearer.startsWith('Bearer ') ? bearer.slice(7).trim() : null)
    ?? (cookieToken ? decodeURIComponent(cookieToken) : null);
  if (presented) {
    await revokeSessionToken(presented).catch(() => {});
  }

  // Suspend paid capabilities locally. Provider billing is untouched —
  // the response + UI state this explicitly (manual step at the provider).
  await prisma.subscription.updateMany({
    where: { userId: user.id },
    data: { status: 'cancelled', cancelAtPeriodEnd: true },
  });

  // Count owned footprint for the audit record (deleted with the user).
  const [sites, articles, opportunities] = await Promise.all([
    prisma.connectedSite.count({ where: { userId: user.id } }),
    prisma.article.count({ where: { userId: user.id } }),
    prisma.growthOpportunity.count({ where: { userId: user.id } }),
  ]);

  await prisma.user.delete({ where: { id: user.id } });

  return NextResponse.json({
    ok: true,
    data: {
      deleted: true,
      removed: { sites, articles, opportunities },
      retained: {
        anonymousAnalytics: 'ToolEvent rows carry no user link and are pruned by age (90d)',
        webhookIdempotency: 'ProcessedEvent rows carry no user link and prevent duplicate processing',
      },
      manualSteps: [
        user.subscription?.paddleSubscriptionId
          ? 'Cancel your legacy subscription with the Paddle payment provider using the subscription-management link in your Paddle receipt or at paddle.net — local access is already suspended.'
          : 'Cancel your subscription with the Polar payment provider through Billing & Subscription and the Polar Customer Portal to stop future recurring payments — local access is already suspended.',
        'Reconnecting Google services elsewhere is unaffected; BlogPilot tokens were deleted with the account.',
      ],
    },
  });
}
