'use client';

import { usePathname } from 'next/navigation';
import { SiteHeader } from '@/components/site-header';
import { SiteFooter } from '@/components/site-footer';
import { SiteMotion } from '@/components/site-motion';
import { Toaster } from '@/components/ui/sonner';
import { CookieConsent } from '@/components/cookie-consent';

function SkipLink({ label, target }: { label: string; target: string }) {
  return (
    <a
      href={target}
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-xl focus:bg-white focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-slate-950 focus:shadow-2xl focus:outline-none"
    >
      {label}
    </a>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  const isAuthSurface =
    pathname === '/login' ||
    pathname === '/signup' ||
    pathname?.startsWith('/invite/');

  const isDashboard = pathname?.startsWith('/dashboard');
  const isLanding = pathname === '/';

  if (isAuthSurface) {
    return (
      <>
        <SkipLink label="Skip to main content" target="#main-content" />
        {children}
        <Toaster />
      </>
    );
  }

  if (isDashboard) {
    return (
      <div className="blogpilot-workspace-shell fixed inset-0 z-0 h-[100svh] w-screen min-w-0 overflow-hidden bg-[#FCFAF6] text-foreground">
        <SkipLink label="Skip to workspace content" target="#workspace-main" />
        <div className="h-full min-h-0 w-full min-w-0">
          {children}
        </div>
        <Toaster />
      </div>
    );
  }

  if (isLanding) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <SiteHeader />
        <SkipLink label="Skip to main content" target="#main-content" />
        <main id="main-content" className="pt-0">
          {children}
        </main>
        <CookieConsent />
        <Toaster />
      </div>
    );
  }

  return (
    <SiteMotion>
      <div className="app-backdrop min-h-screen bg-background text-foreground transition-colors duration-200">
        <SiteHeader />
        <SkipLink label="Skip to main content" target="#main-content" />
        <main id="main-content" className="mx-auto w-full max-w-[1280px] px-5 pb-16 pt-[104px] sm:px-8 lg:px-10">
          {children}
        </main>
        <SiteFooter />
        <CookieConsent />
        <Toaster />
      </div>
    </SiteMotion>
  );
}
