import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Next.js 16 proxy convention (formerly middleware.ts). Runs in the same edge
// runtime; this implementation only uses Web-standard APIs (crypto.subtle,
// atob, TextEncoder), so authentication behavior is unchanged from the
// previous middleware-based setup.

const AUTH_COOKIE = 'auth_session';

const STATIC_EXTENSIONS = ['.ico', '.svg', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.woff', '.woff2', '.ttf', '.eot', '.css', '.js', '.map'];

const PUBLIC_API_PATHS = [
  '/api/auth/login',
  '/api/auth/signup',
  '/api/auth/me',
  '/api/auth/logout',
  '/api/auth/google',
  '/api/stripe/webhook',
  '/api/paddle/webhook',
  '/api/polar/webhook',
  '/api/paypal/webhook',
  '/api/paypal/capture',
  '/api/health',
  '/api/airtm/webhook',
  '/api/payeer/callback',
  // Free tools are public marketing features; each route enforces its own
  // SSRF validation and per-IP rate limiting.
  '/api/free-tools',
  // Affiliate click tracker must be reachable by anonymous article visitors.
  '/api/aff',
  // OAuth callbacks arrive from Google's servers without a session cookie;
  // both flows validate their own signed state parameters.
  '/api/google/auth/callback',
  // Scheduled jobs are invoked server-to-server (Vercel Cron / self-host
  // cron) without a session; each enforces its own CRON_SECRET bearer check
  // in its route handler. ALL cron paths must be listed here, otherwise the
  // edge gate rejects the scheduler's bearer token before the route runs.
  '/api/gsc/sync/cron',
  '/api/growth/opportunities/cron',
  '/api/growth/autopilot/cron',
  '/api/maintenance/prune',
];

const PUBLIC_PAGE_PATHS = [
  '/',
  '/login',
  '/signup',
  '/free-tools',
  // Public marketing, comparison, and legal surfaces must
  // remain crawlable without an authenticated session.
  '/features',
  '/pricing',
  '/guides',
  '/about',
  '/methodology',
  '/compare',
  '/faq',
  '/cookies',
  '/contact',
  '/privacy',
  '/terms',
  '/site-map',
  '/llms.txt',
  '/invite',
  // SEO infrastructure must be crawlable by search engines and social
  // scrapers: sitemap, robots, PWA manifest, and generated OG/icon images.
  '/sitemap.xml',
  '/robots.txt',
  '/manifest.webmanifest',
  '/opengraph-image',
  '/twitter-image',
  '/icon',
  '/apple-icon',
];

async function verifySessionToken(token: string): Promise<boolean> {
  const secret = process.env.AUTH_SECRET;
  if (!secret) return false;

  try {
    const [encoded, signature] = token.split('.');
    if (!encoded || !signature) return false;

    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify'],
    );

    const sigBytes = Uint8Array.from(atob(signature.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const valid = await crypto.subtle.verify('HMAC', key, sigBytes, encoder.encode(encoded));
    if (!valid) return false;

    const data = JSON.parse(atob(encoded.replace(/-/g, '+').replace(/_/g, '/')));
    if (data.exp && Date.now() > data.exp) return false;
    if (!data.userId) return false;

    return true;
  } catch {
    return false;
  }
}

function hasValidSessionFormat(request: NextRequest): boolean {
  const cookie = request.cookies.get(AUTH_COOKIE);
  if (!cookie?.value) return false;
  const parts = cookie.value.split('.');
  return parts.length === 2 && parts[0].length > 0 && parts[1].length > 0;
}

/**
 * Bearer sessions (Phase 13 fix): routes accept `Authorization: Bearer`
 * sessions (mobile apps, integrations, server-to-server), so the edge gate
 * must too — previously it inspected the cookie only and 401'd every valid
 * Bearer call before the route ran. Same HMAC + expiry verification as
 * cookies; revocation stays enforced at the route layer for sensitive ops.
 */
function bearerToken(request: NextRequest): string | null {
  const auth = request.headers.get('authorization');
  if (auth && auth.startsWith('Bearer ')) {
    const token = auth.slice(7).trim();
    if (token.length > 0) return token;
  }
  return null;
}

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Public, read-only design review is enabled only by Netlify's
  // Deploy Preview build context. Restrict the bypass to dashboard page
  // navigation; API routes and state-changing requests remain protected.
  const isDashboardPage = pathname === '/dashboard' || pathname.startsWith('/dashboard/');
  const isReadOnlyNavigation = request.method === 'GET' || request.method === 'HEAD';
  if (
    process.env.NEXT_PUBLIC_AQUA_VISUAL_DEMO === 'true' &&
    isDashboardPage &&
    isReadOnlyNavigation
  ) {
    return NextResponse.next();
  }

  const isStaticAsset = pathname.startsWith('/_next') || pathname.startsWith('/favicon') || STATIC_EXTENSIONS.some(ext => pathname.endsWith(ext));
  if (isStaticAsset) {
    return NextResponse.next();
  }

  if (PUBLIC_PAGE_PATHS.some(p => pathname === p || pathname.startsWith(p + '/'))) {
    return NextResponse.next();
  }

  if (pathname.startsWith('/api/')) {
    if (PUBLIC_API_PATHS.some(p => pathname === p || pathname.startsWith(p + '/'))) {
      return NextResponse.next();
    }

    const bearer = bearerToken(request);
    if (bearer) {
      const valid = await verifySessionToken(bearer);
      if (!valid) {
        return NextResponse.json({ ok: false, error: 'Invalid or expired session' }, { status: 401 });
      }
      return NextResponse.next();
    }

    if (!hasValidSessionFormat(request)) {
      return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
    }

    const cookie = request.cookies.get(AUTH_COOKIE);
    const valid = await verifySessionToken(cookie!.value);
    if (!valid) {
      return NextResponse.json({ ok: false, error: 'Invalid or expired session' }, { status: 401 });
    }

    return NextResponse.next();
  }

  if (!hasValidSessionFormat(request)) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  const cookie = request.cookies.get(AUTH_COOKIE);
  const valid = await verifySessionToken(cookie!.value);
  if (!valid) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
