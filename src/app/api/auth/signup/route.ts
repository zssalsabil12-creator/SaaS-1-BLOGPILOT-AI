import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { hashPassword, createSessionToken, COOKIE_NAME, getAuthConfigurationIssue } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS, getClientIp } from '@/lib/rate-limit';

const signupSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().min(2, 'Name is required').max(100).optional(),
});

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = await checkRateLimit(`signup:${ip}`, RATE_LIMITS.signup);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Too many signup attempts. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }

  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    const firstError = parsed.error.issues[0]?.message || 'Invalid input';
    return NextResponse.json({ ok: false, error: firstError, details: parsed.error.flatten() }, { status: 400 });
  }

  const { email, password, name } = parsed.data;
  const normalizedEmail = email.toLowerCase().trim();

  const configurationIssue = getAuthConfigurationIssue();
  if (configurationIssue) {
    console.error('[auth/signup] production configuration is incomplete:', configurationIssue);
    return NextResponse.json(
      {
        ok: false,
        code: 'AUTH_NOT_READY',
        error: 'Account creation is temporarily unavailable because the server is not fully configured. Please try again later.',
      },
      { status: 503 },
    );
  }

  try {
    const existing = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existing) {
      return NextResponse.json({ ok: false, error: 'An account with this email already exists. Please log in.' }, { status: 409 });
    }

    const passwordHash = hashPassword(password);

    // Commit the user record only if session creation also succeeds. This
    // prevents an orphaned account that exists in the database but cannot log in.
    const { user, token } = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          email: normalizedEmail,
          name: name || normalizedEmail.split('@')[0],
          passwordHash,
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

    const res = NextResponse.json({
      ok: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        credits: user.credits,
        subscription: {
          plan: user.subscription?.plan || 'free',
          status: user.subscription?.status || 'active',
        },
      },
    }, { status: 201 });

    res.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 30 * 24 * 60 * 60,
      path: '/',
    });

    return res;
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code === 'P2002') {
      return NextResponse.json(
        { ok: false, error: 'An account with this email already exists. Please log in.' },
        { status: 409 },
      );
    }
    console.error('Signup error:', error);
    return NextResponse.json(
      { ok: false, error: 'Account creation is temporarily unavailable. Please try again later.' },
      { status: 503 },
    );
  }
}
