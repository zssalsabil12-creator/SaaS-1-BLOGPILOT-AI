import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import {
  isGoogleSignInConfigured,
  getGoogleSignInUrl,
  GOOGLE_SIGNIN_STATE_COOKIE,
} from '@/lib/google-signin';
import { getAuthConfigurationIssue } from '@/lib/auth';
import { ALL_TOOLS } from '@/lib/free-tools/tool-registry';
import { checkRateLimit, RATE_LIMITS, getClientIp } from '@/lib/rate-limit';

const TOOL_SLUGS = new Set(ALL_TOOLS.map((t) => t.slug));

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error('AUTH_SECRET is required');
  return secret;
}

function signState(payload: string): string {
  const hmac = crypto.createHmac('sha256', getAuthSecret());
  hmac.update(payload);
  return hmac.digest('base64url');
}

export async function GET(req: Request) {
  const ip = getClientIp(req);
  const rl = await checkRateLimit(`google-login:${ip}`, RATE_LIMITS.login);
  if (!rl.allowed) {
    return NextResponse.redirect(new URL('/login?error=google_rate_limited', req.url));
  }

  const configurationIssue = getAuthConfigurationIssue();
  if (configurationIssue) {
    console.error('[auth/google] production configuration is incomplete:', configurationIssue);
    return NextResponse.redirect(new URL('/login?error=google_signin_failed', req.url));
  }

  if (!isGoogleSignInConfigured()) {
    return NextResponse.redirect(new URL('/login?error=google_not_configured', req.url));
  }

  const url = new URL(req.url);
  const redirectUri = `${url.origin}/api/auth/google/callback`;

  const nonce = crypto.randomBytes(16).toString('base64url');
  // Funnel attribution (Phase 10): validated tool slug + client ref travel
  // inside the signed state so OAuth signups join the anonymous journey.
  // Anything unrecognized is dropped, never trusted.
  const fromParam = url.searchParams.get('from');
  const fromTool = fromParam && fromParam.startsWith('tool-') && TOOL_SLUGS.has(fromParam.slice(5))
    ? fromParam.slice(5)
    : undefined;
  const refParam = url.searchParams.get('ref')?.slice(0, 64) || undefined;
  const payload = JSON.stringify({
    nonce, ts: Date.now(), redirectUri,
    ...(fromTool ? { fromTool, ref: refParam ?? null } : {}),
  });
  const payloadB64 = Buffer.from(payload).toString('base64url');
  const sig = signState(payloadB64);
  const state = `${payloadB64}.${sig}`;

  const authUrl = getGoogleSignInUrl(state, redirectUri);

  const res = NextResponse.redirect(authUrl);
  res.cookies.set(GOOGLE_SIGNIN_STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 600,
    path: '/',
  });
  return res;
}
