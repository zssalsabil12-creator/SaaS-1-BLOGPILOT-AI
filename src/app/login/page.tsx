'use client';

import { useEffect, useState } from 'react';
import { useCurrentYear } from '@/hooks/use-hydration-safe-time';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ArrowLeft, Mail, Lock, Zap, Globe, ShieldCheck, TrendingUp } from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { getSafeRedirectParam } from '@/lib/utils';
import { GoogleSignInButton, AuthDivider } from '@/components/auth/google-signin-button';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';

const GOOGLE_ERRORS: Record<string, string> = {
  google_denied: 'Google sign-in was cancelled.',
  google_not_configured: 'Google sign-in is not configured yet.',
  google_rate_limited: 'Too many attempts. Please try again later.',
  google_state_mismatch: 'Sign-in session expired. Please try again.',
  google_email_unverified: 'Your Google email is not verified.',
  google_invalid_response: 'Invalid response from Google.',
  google_error: 'Google sign-in failed.',
  google_signin_failed: 'Could not sign in with Google. Please try again.',
};

export default function LoginPage() {
  // Hydration-safe: server + first paint render the same frozen year.
  const currentYear = useCurrentYear(new Date().getFullYear());
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const login = useAppStore(s => s.login);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const googleError = params.get('error');
    if (googleError) {
      setError(GOOGLE_ERRORS[googleError] || 'Sign-in failed. Please try again.');
      window.history.replaceState({}, '', '/login');
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Login failed.');
      } else {
        if (data?.user) {
          login(data.user);
        }
        window.location.href = getSafeRedirectParam();
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Network error.'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen bg-background">
      {/* Back link */}
      <div className="absolute left-4 top-4 z-20">
        <Button variant="ghost" size="sm" asChild className="text-muted-foreground hover:text-foreground">
          <Link href="/">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Link>
        </Button>
      </div>

      {/* Brand panel (desktop) */}
      <div className="relative hidden w-[42%] flex-col justify-between overflow-hidden border-r border-[#D6D0C0] bg-[#F1EDE3] p-10 pt-16 lg:flex">
        <div
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(109,122,128,.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(109,122,128,.05) 1px, transparent 1px)',
            backgroundSize: '22px 22px',
          }}
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(30rem 22rem at 8% 12%, rgba(47,107,76,.09), transparent 68%), radial-gradient(26rem 18rem at 92% 88%, rgba(196,150,92,.12), transparent 70%)',
          }}
          aria-hidden="true"
        />

        <Link href="/" className="relative z-10 inline-flex items-center gap-3" aria-label="BlogPilot home">
          <span className="font-display text-[26px] font-semibold leading-none tracking-[-0.045em] text-[#14171A]">
            BlogPilot<span className="text-[#8F5A14]">.</span>
          </span>
        </Link>

        <div className="relative z-10 max-w-md">
          <p className="site-kicker text-[#8F5A14]">Evidence-backed content operations</p>
          <h2 className="mt-4 font-serif text-[2.15rem] font-normal leading-[1.1] tracking-[-0.028em] text-balance text-[#14171A]">
            Research, write, and publish with <span className="text-[#1D4B37]">evidence</span> behind it
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-[#4A504C]">
            Research opportunities, build evidence-backed content, and manage publishing
            from one connected SEO and GEO workspace
          </p>

          <ul className="mt-8 space-y-4">
            {[
              { icon: Zap, title: 'Evidence-backed generation', desc: 'Drafts with structure, metadata, sources, and internal links' },
              { icon: Globe, title: 'Connected publishing', desc: 'Publish through supported WordPress and Blogger workflows' },
              { icon: TrendingUp, title: 'Competitor context', desc: 'See gaps and opportunities before you write' },
              { icon: ShieldCheck, title: 'Security controls', desc: 'Encrypted credentials and server-side session checks' },
            ].map((f) => (
              <li key={f.title} className="flex items-start gap-3">
                <span className="icon-tile mt-0.5 size-9 shrink-0">
                  <f.icon className="size-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#14171A]">{f.title}</p>
                  <p className="text-xs text-[#6A685D]">{f.desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[#75736A]">
          © {currentYear} BlogPilot AI — All rights reserved
        </p>
      </div>

      {/* Form panel */}
      <div className="relative z-10 flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <div className="mb-8 flex flex-col items-center lg:hidden">
            <Link href="/" className="mb-5 inline-flex items-center justify-center" aria-label="BlogPilot home">
              <span className="font-display text-[30px] font-semibold leading-none tracking-[-0.045em] text-[#111614]">
                BlogPilot
              </span>
            </Link>
            <h1 className="tracking-display sr-only">Welcome back</h1>
            <p className="tracking-display text-2xl font-bold" aria-hidden="true">Welcome back</p>
            <p className="mt-1 text-sm text-muted-foreground">Sign in to your BlogPilot AI account</p>
          </div>

          <div className="hidden mb-8 lg:block">
            <h1 className="tracking-display text-3xl font-bold">Welcome back</h1>
            <p className="mt-1 text-sm text-muted-foreground">Sign in to continue to your workspace</p>
          </div>

          <Card className="site-card overflow-hidden rounded-[10px]">
            <CardContent className="p-7 pt-7">
              <GoogleSignInButton label="Continue with Google" />
              <AuthDivider />
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="email"
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-11 rounded-[8px] pl-10"
                      required
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="password"
                      type="password"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-11 rounded-[8px] pl-10"
                      required
                    />
                  </div>
                </div>

                {error && (
                  <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {error}
                  </p>
                )}

                <Button
                  type="submit"
                  disabled={isLoading}
                  className="h-11 w-full rounded-[3px] bg-[#111614] text-sm font-semibold text-white shadow-lg shadow-brand/25 transition hover:bg-[#1D4B37]"
                >
                  {isLoading ? (
                    <span className="inline-flex items-center gap-2">
                      <span className="size-4 animate-spin rounded-[3px] border-2 border-slate-900/40 border-t-slate-900" />
                      Signing in...
                    </span>
                  ) : (
                    'Sign in'
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Don&apos;t have an account?{' '}
            <Link href="/signup" className="font-medium text-primary hover:underline">
              Create one free
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
