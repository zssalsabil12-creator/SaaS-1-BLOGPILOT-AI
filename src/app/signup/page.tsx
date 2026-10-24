'use client';

import { useState, useEffect } from 'react';
import { useCurrentYear } from '@/hooks/use-hydration-safe-time';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ArrowLeft, Mail, Lock, User, Gift, CheckCircle2, WandSparkles } from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { getSafeRedirectParam } from '@/lib/utils';
import { GoogleSignInButton, AuthDivider } from '@/components/auth/google-signin-button';
import { ALL_TOOLS } from '@/lib/free-tools/tool-registry';
import { trackToolEvent } from '@/lib/free-tools/tracking';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';

const TOOL_SLUGS = new Set(ALL_TOOLS.map((t) => t.slug));

/** ?from=tool-<slug> → validated tool attribution for the funnel. */
function toolFromParam(): string | null {
  try {
    const from = new URLSearchParams(window.location.search).get('from');
    if (from && from.startsWith('tool-')) {
      const slug = from.slice(5);
      if (TOOL_SLUGS.has(slug)) return slug;
    }
  } catch { /* ignore */ }
  return null;
}

export default function SignupPage() {
  // Hydration-safe: server + first paint render the same frozen year.
  const currentYear = useCurrentYear(new Date().getFullYear());
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [fromTool, setFromTool] = useState<string | null>(null);
  const [toolSummary, setToolSummary] = useState<string | null>(null);
  const [oauthQuery, setOauthQuery] = useState<string | undefined>(undefined);
  const login = useAppStore(s => s.login);

  useEffect(() => {
    const slug = toolFromParam();
    if (slug) {
      setFromTool(slug);
      trackToolEvent(slug, 'signup_started');
      try {
        const params = new URLSearchParams({ from: `tool-${slug}` });
        const ref = localStorage.getItem('bp_ref');
        if (ref) params.set('ref', ref.slice(0, 64));
        setOauthQuery(params.toString());
        const raw = localStorage.getItem('bp_tool_seed');
        if (raw) {
          const seed = JSON.parse(raw) as { tool?: string; summary?: string };
          if (seed?.tool === slug && seed?.summary) setToolSummary(seed.summary.slice(0, 200));
        }
      } catch { /* ignore */ }
    }
  }, []);

  const finishSignup = (user: { id: string; email: string; name: string | null } | null) => {
    if (fromTool) trackToolEvent(fromTool, 'signup_completed');
    if (user) {
      login(user as never);
    }
    window.location.href = getSafeRedirectParam();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      setIsLoading(false);
      return;
    }

    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Signup failed.');
      } else {
        finishSignup(data?.user ?? null);
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Network error.'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen bg-background">
      <div className="aurora opacity-70" />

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
              'radial-gradient(30rem 22rem at 8% 12%, rgba(196,150,92,.12), transparent 68%), radial-gradient(26rem 18rem at 92% 88%, rgba(47,107,76,.09), transparent 70%)',
          }}
          aria-hidden="true"
        />

        <Link href="/" className="relative z-10 inline-flex items-center gap-3" aria-label="BlogPilot home">
          <span className="font-display text-[26px] font-semibold leading-none tracking-[-0.045em] text-[#14171A]">
            BlogPilot<span className="text-[#8F5A14]">.</span>
          </span>
        </Link>

        <div className="relative z-10 max-w-md">
          <div className="mb-5 inline-flex items-center gap-2 rounded-[2px] border border-[#8F5A14]/35 bg-white/60 px-4 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[#8F5A14]">
            <Gift className="h-3.5 w-3.5" />
            10 free credits — no card required
          </div>
          <h2 className="font-serif text-[2.15rem] font-normal leading-[1.1] tracking-[-0.028em] text-balance text-[#14171A]">
            Start building content with <span className="text-[#1D4B37]">evidence</span> today
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-[#4A504C]">
            Start with a connected workflow for SEO research, content, GEO readiness,
            and publishing — then scale when the workflow proves useful
          </p>

          <ul className="mt-8 space-y-3">
            {[
              'Structured SEO drafts with metadata, headings & links',
              'Competitor context built into research workflows',
              'Publish through supported WordPress or Blogger integrations',
              'Change or cancel your plan through available billing controls',
            ].map((point) => (
              <li key={point} className="flex items-start gap-3 text-sm">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#8F5A14]" />
                <span className="text-muted-foreground">{point}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 text-xs text-muted-foreground/70">
          © {currentYear} BlogPilot AI — All rights reserved.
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
            <h1 className="tracking-display sr-only">Create your account</h1>
            <p className="tracking-display text-2xl font-bold" aria-hidden="true">Create your account</p>
            <p className="mt-1 text-sm text-muted-foreground">Start with 10 free credits</p>
          </div>

          <div className="hidden mb-8 lg:block">
            <h1 className="tracking-display text-3xl font-bold">Create your account</h1>
            <p className="mt-1 text-sm text-muted-foreground">Free to start — no credit card required</p>
          </div>

          {fromTool && (
            <div className="mb-5 flex items-start gap-3 rounded-[8px] border border-foreground/15 bg-card p-4">
              <WandSparkles className="mt-0.5 size-4 shrink-0 text-foreground" />
              <div className="min-w-0 text-sm">
                <p className="font-semibold">Pick up where your free tool left off</p>
                <p className="mt-0.5 text-muted-foreground">
                  {toolSummary ?? 'Your result is saved — create a free account to turn it into ranked, executable opportunities.'}
                </p>
              </div>
            </div>
          )}

          <Card className="site-card overflow-hidden rounded-[10px]">
            <CardContent className="p-7 pt-7">
              <GoogleSignInButton label="Sign up with Google" extraQuery={oauthQuery} />
              <AuthDivider />
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="name">Name</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="name"
                      type="text"
                      placeholder="Your name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="h-11 rounded-[8px] pl-10"
                    />
                  </div>
                </div>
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
                      placeholder="At least 8 characters"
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
                      Creating account...
                    </span>
                  ) : (
                    'Create free account'
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Already have an account?{' '}
            <Link href="/login" className="font-medium text-primary hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
