import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import prisma from '@/lib/prisma';
import { createSessionToken, COOKIE_NAME, getAuthConfigurationIssue } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS, getClientIp } from '@/lib/rate-limit';
import {
  exchangeSignInCode,
  GOOGLE_SIGNIN_STATE_COOKIE,
} from '@/lib/google-signin';

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error('AUTH_SECRET is required');
  return secret;
}

function verifyStateSig(payload: string, sig: string): boolean {
  const hmac = crypto.createHmac('sha256', getAuthSecret());
  hmac.update(payload);
  const expected = hmac.digest('base64url');
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

function parseCookie(req: Request, name: string): string | null {
  const cookieHeader = req.headers.get('cookie');
  if (!cookieHeader) return null;
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function loginRedirect(req: Request, error: string): NextResponse {
  const res = NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(error)}`, req.url));
  res.cookies.set(GOOGLE_SIGNIN_STATE_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
  return res;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  // Abuse protection: code exchange hits Google token APIs.
  const rl = await checkRateLimit(`google-callback:${getClientIp(req)}`, RATE_LIMITS.login);
  if (!rl.allowed) {
    return loginRedirect(req, 'google_rate_limited');
  }
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const oauthError = url.searchParams.get('error');

  if (oauthError) {
    return loginRedirect(req, oauthError === 'access_denied' ? 'google_denied' : 'google_error');
  }

  if (!code || !state) {
    return loginRedirect(req, 'google_invalid_response');
  }

  const configurationIssue = getAuthConfigurationIssue();
  if (configurationIssue) {
    console.error('[auth/google/callback] production configuration is incomplete:', configurationIssue);
    return loginRedirect(req, 'google_signin_failed');
  }

  try {
    const dotIdx = state.indexOf('.');
    if (dotIdx === -1) throw new Error('Missing signature');

    const payloadB64 = state.substring(0, dotIdx);
    const sig = state.substring(dotIdx + 1);
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));

    if (!decoded.nonce || !decoded.ts || Date.now() - decoded.ts > 600_000) {
      throw new Error('Invalid or expired state');
    }
    if (!verifyStateSig(payloadB64, sig)) {
      throw new Error('Invalid state signature');
    }

    const cookieState = parseCookie(req, GOOGLE_SIGNIN_STATE_COOKIE);
    if (cookieState && cookieState !== state) {
      return loginRedirect(req, 'google_state_mismatch');
    }

    const redirectUri = decoded.redirectUri || `${url.origin}/api/auth/google/callback`;
    const profile = await exchangeSignInCode(code, redirectUri);

    if (!profile.emailVerified) {
      return loginRedirect(req, 'google_email_unverified');
    }

    let user = await prisma.user.findUnique({
      where: { email: profile.email },
      include: { subscription: true },
    });

    const isNewUser = user === null;
    if (!user) {
      // Keep account creation and session signing atomic, just like password
      // signup, so a failed session cannot leave an unusable Google account.
      const created = await prisma.$transaction(async (tx) => {
        const createdUser = await tx.user.create({
          data: {
            email: profile.email,
            name: profile.name || profile.email.split('@')[0],
            image: profile.picture,
            passwordHash: null,
            credits: 10,
            subscription: {
              create: {
                plan: 'free',
                status: 'active',
              },
            },
          },
          include: {
            subscription: true,
          },
        });

        const sessionToken = createSessionToken({
          userId: createdUser.id,
          email: createdUser.email,
          name: createdUser.name,
        });
        return { user: createdUser, token: sessionToken };
      });
      user = created.user;
      var token = created.token;
    } else {
      if (!user.subscription) {
        await prisma.subscription.create({
          data: {
            userId: user.id,
            plan: 'free',
            status: 'active',
          },
        }).catch(() => {});
      }
      const updates: { name?: string; image?: string } = {};
      if (!user.name && profile.name) updates.name = profile.name;
      if (!user.image && profile.picture) updates.image = profile.picture;
      if (Object.keys(updates).length > 0) {
        await prisma.user.update({ where: { id: user.id }, data: updates });
      }
    }

    const token = typeof tokenFromNewUser !== 'undefined'
      ? tokenFromNewUser
      : createSessionToken({
          userId: user.id,
          email: user.email,
          name: user.name,
        });

    // Funnel attribution for OAuth signups (Phase 10): new users arriving
    // from a free tool join the anonymous journey via the signed ref.
    if (isNewUser && typeof decoded.fromTool === 'string' && decoded.fromTool.length <= 80) {
      const ref = typeof decoded.ref === 'string' ? decoded.ref.slice(0, 64) : null;
      await prisma.toolEvent.create({
        data: { tool: decoded.fromTool, event: 'signup_completed', ref },
      }).catch(() => {});
    }

    const res = NextResponse.redirect(new URL('/dashboard', req.url));
    res.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 30 * 24 * 60 * 60,
      path: '/',
    });
    res.cookies.set(GOOGLE_SIGNIN_STATE_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
    return res;
  } catch (err) {
    console.error('Google sign-in callback error:', err);
    return loginRedirect(req, 'google_signin_failed');
  }
}
