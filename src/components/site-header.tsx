'use client';

import { useState, useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, Menu, X, LogOut, UserRound, LayoutDashboard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { href: '/free-tools', label: 'Free Tools' },
  { href: '/#pricing', label: 'Pricing' },
] as const;

type HeaderUser = {
  name: string | null;
  email: string;
  credits?: number;
  subscription?: { plan?: string | null } | null;
};

function getInitials(name: string | null, email: string) {
  if (name) return name.split(/\s+/).filter(Boolean).map((part) => part[0]).join('').slice(0, 2).toUpperCase();
  return email.slice(0, 2).toUpperCase();
}

function HeaderAccount({ user, cream }: { user: HeaderUser; cream: boolean }) {
  const initial = getInitials(user.name, user.email);
  const displayName = user.name || user.email;

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    window.location.href = '/';
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className={cn(
            'rounded-[3px] px-3 py-2.5 text-[14.5px] font-semibold transition-colors focus-visible:ring-2',
            cream
              ? 'text-[#4A504C] hover:bg-[#111614] hover:text-[#111614] focus-visible:ring-[#1D4B37]/45'
              : 'text-[#4A504C] hover:text-[#111614] focus-visible:ring-[#1D4B37]/45',
          )}
          aria-label="Open account menu"
        >
          Account
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={10} className="w-72 rounded-[8px] border-[#3A3120]/12 bg-[#FCF9F1] p-2 text-[#1C2142] shadow-2xl shadow-black/20">
        <DropdownMenuLabel className="rounded-[8px] bg-[#3A3120]/[0.04] px-3 py-2.5">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-[8px] bg-[linear-gradient(135deg,#1D4B37_0%,#9FC4B0_58%,#d946ef_100%)] text-[12.5px] font-black text-white">{initial}</span>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-[#10143A]">{displayName}</div>
              <div className="truncate text-xs font-normal text-slate-500">{user.email}</div>
            </div>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="my-2 bg-[#3A3120]/10" />
        <DropdownMenuItem asChild className="rounded-[8px] text-[#1C2142]/85 focus:bg-[#3A3120]/[0.06] focus:text-[#10143A]">
          <Link href="/dashboard"><LayoutDashboard className="size-4 text-cyan-700" />Open workspace</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="rounded-[8px] text-[#1C2142]/85 focus:bg-[#3A3120]/[0.06] focus:text-[#10143A]">
          <Link href="/dashboard/settings"><UserRound className="size-4 text-violet-600" />Account settings</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator className="my-2 bg-[#3A3120]/10" />
        <DropdownMenuItem onClick={handleLogout} className="rounded-[8px] text-rose-600 focus:bg-rose-500/10 focus:text-rose-700">
          <LogOut className="size-4" />Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Logo({ cream }: { cream: boolean }) {
  return (
    <Link
      href="/"
      className={cn(
        'group flex shrink-0 items-center rounded-[8px] focus-visible:outline-none focus-visible:ring-2',
        cream ? 'text-[#111614] focus-visible:ring-[#1D4B37]/45' : 'text-[#111614] focus-visible:ring-[#1D4B37]/45',
      )}
      aria-label="BlogPilot home"
    >
      <span className="font-display text-[22px] font-semibold leading-none tracking-[-0.045em]">
        BlogPilot<span className={cream ? 'text-[#8F5A14]' : 'text-[#8F5A14]'}>.</span>
      </span>
    </Link>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const isHome = pathname === '/';
  const subscribeToHomeScroll = useCallback((listener: () => void) => {
    if (!isHome) return () => {};
    window.addEventListener('scroll', listener, { passive: true });
    return () => window.removeEventListener('scroll', listener);
  }, [isHome]);
  const getScrollSnapshot = useCallback(() => isHome && window.scrollY > 24, [isHome]);
  const hasScrolled = useSyncExternalStore(subscribeToHomeScroll, getScrollSnapshot, () => false);
  const onHero = isHome && !hasScrolled;
  const [mobileOpen, setMobileOpen] = useState(false);
  const [user, setUser] = useState<HeaderUser | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setMobileOpen(false), []);


  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/me')
      .then(async (response) => {
        if (!response.ok) return null;
        const json = await response.json();
        return json?.user ?? null;
      })
      .then((nextUser) => {
        if (!cancelled) setUser(nextUser);
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === 'Tab' && menuRef.current) {
        const focusable = menuRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, close]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    triggerRef.current?.setAttribute('aria-expanded', mobileOpen ? 'true' : 'false');
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);

  return (
    <header className="site-header fixed inset-x-0 top-0 z-[100] h-[70px]">
      <div className={cn('pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent to-transparent', isHome ? 'via-[#8F5A14]/45' : 'via-[#8F5A14]/55')} />
        <div
          className={cn(
            'absolute inset-0 border-b backdrop-blur-[10px] transition-[background-color,border-color,box-shadow] duration-300',
            isHome
              ? onHero
                ? 'border-[#E2E3DE]/70 bg-[#FFFFFF]/84 shadow-[0_10px_28px_-22px_rgba(18,51,62,.28)]'
                : 'border-[#E2E3DE] bg-[#FFFFFF]/92 shadow-[0_10px_28px_-22px_rgba(18,51,62,.28)]'
              : 'border-[#E2E3DE]/70 bg-[#FFFFFF]/84 shadow-[0_10px_28px_-22px_rgba(18,51,62,.28)]',
          )}
          aria-hidden="true"
        />
      <div className="relative mx-auto flex h-[70px] max-w-[1320px] items-center justify-between gap-6 px-5 sm:px-7 lg:px-9">
        <Logo cream={isHome} />
        <nav aria-label="Site" className="hidden items-center gap-1 md:flex">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href || pathname.startsWith(item.href + '/');
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'rounded-[3px] px-5 py-2.5 tracking-[-0.012em] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2',
                  isHome ? 'text-[14.5px] font-medium' : 'text-[15px] font-semibold',
                  isHome
                    ? 'text-[#4A504C] hover:text-[#111614] focus-visible:ring-[#1D4B37]/45'
                    : active
                      ? 'text-[#111614] focus-visible:ring-[#1D4B37]/45'
                      : 'text-[#666B66] hover:text-[#111614] focus-visible:ring-[#1D4B37]/45',
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {user ? (
            <HeaderAccount user={user} cream={isHome} />
          ) : (
            <>
              <Link
                href="/login"
                className={cn(
                  'hidden px-3 py-2.5 text-[14.5px] font-medium transition-colors hover:text-[#111614] focus-visible:outline-none focus-visible:ring-2 sm:inline-flex',
                  isHome ? 'text-[#4A504C] hover:text-[#111614] focus-visible:ring-[#1D4B37]/45' : 'text-[#4A504C] focus-visible:ring-[#1D4B37]/45',
                )}
              >
                Log in
              </Link>
              <Button
                asChild
                size="sm"
                variant="secondary"
                className={cn(
                  'hidden h-10 rounded-[3px] px-5 text-sm font-bold shadow-[0_8px_28px_-14px_rgba(0,0,0,.35)] transition-colors sm:inline-flex',
                  isHome
                    ? 'border border-[#111614] bg-[#111614] text-white shadow-[0_10px_24px_-14px_rgba(18,51,62,.7)] hover:-translate-y-0.5 hover:bg-[#1D4B37] hover:text-white'
                    : 'border border-[#111614] bg-[#111614] text-white shadow-[0_10px_24px_-14px_rgba(18,51,62,.7)] hover:-translate-y-0.5 hover:bg-[#1D4B37] hover:text-white',
                )}
              >
                <Link href="/signup">
                  Get started <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </>
          )}
          <Button
            ref={triggerRef}
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            variant="outline"
            size="icon"
            className={cn(
              'size-10 rounded-[8px] shadow-none transition-colors md:hidden',
              isHome
                ? 'border-slate-200/80 bg-white/80 text-slate-700 hover:bg-slate-100'
                : 'border-slate-200/80 bg-white/80 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-100 dark:hover:bg-white/[0.1]',
            )}
            aria-expanded={mobileOpen}
            aria-controls="mobile-menu"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          >
            {mobileOpen ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
          </Button>
        </div>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 top-[72px] z-[110] md:hidden" onClick={close}>
          <div className={cn('absolute inset-0 backdrop-blur-sm', isHome ? 'bg-[#111614]/10' : 'bg-[#111614]/10')} aria-hidden="true" />
          <nav
            ref={menuRef}
            id="mobile-menu"
            role="dialog"
            aria-label="Mobile navigation"
            className={cn(
              'relative mx-3 mt-3 overflow-hidden rounded-[10px] border p-3 shadow-[0_24px_60px_-30px_rgba(0,0,0,.55)]',
              isHome ? 'border-[#E2E3DE] bg-[#FFFFFF] shadow-[0_24px_60px_-30px_rgba(18,51,62,.35)]' : 'border-[#E2E3DE] bg-[#FFFFFF] shadow-[0_24px_60px_-30px_rgba(18,51,62,.35)]',
            )}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              {NAV_ITEMS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={close}
                  className={cn(
                    'block rounded-[8px] px-4 py-3.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2',
                    isHome
                      ? 'text-[#4A504C] hover:bg-[#F7F7F4] hover:text-[#111614] focus-visible:ring-[#1D4B37]/45'
                      : 'text-[#4A504C] hover:bg-[#F7F7F4] hover:text-[#111614] focus-visible:ring-[#1D4B37]/45',
                  )}
                >
                  {item.label}
                </Link>
              ))}
            </div>
            <div className={cn('mt-3 border-t pt-3', isHome ? 'border-[rgba(238,233,222,0.14)]' : 'border-[#E2E3DE]')}>
              {user ? (
                <Link
                  href="/dashboard"
                  onClick={close}
                  className={cn(
                    'inline-flex w-full items-center justify-center gap-2 rounded-[8px] px-4 py-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-2',
                    isHome
                      ? 'bg-[#111614] text-white focus-visible:ring-[#1D4B37]/45'
                      : 'bg-[#111614] text-white focus-visible:ring-[#1D4B37]/45',
                  )}
                >
                  <LayoutDashboard className="size-4" aria-hidden="true" />
                  Open workspace
                </Link>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href="/login"
                    onClick={close}
                    className={cn(
                      'inline-flex items-center justify-center rounded-[8px] border px-4 py-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2',
                    isHome
                      ? 'border-[#E2E3DE] bg-[#FFFFFF]/55 text-[#4A504C] hover:bg-[#FFFFFF]/80 focus-visible:ring-[#1D4B37]/45'
                      : 'border-[#E2E3DE] bg-white/55 text-[#4A504C] hover:bg-white/80 focus-visible:ring-[#1D4B37]/45',
                    )}
                  >
                    Log in
                  </Link>
                  <Link
                    href="/signup"
                    onClick={close}
                    className={cn(
                      'inline-flex items-center justify-center rounded-[8px] px-4 py-3 text-sm font-bold focus-visible:outline-none focus-visible:ring-2',
                      isHome
                        ? 'bg-[#111614] text-white focus-visible:ring-[#1D4B37]/45'
                        : 'bg-[#111614] text-white focus-visible:ring-[#1D4B37]/45',
                    )}
                  >
                    Start free
                  </Link>
                </div>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
