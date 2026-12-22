import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { useCurrentYear } from '@/hooks/use-hydration-safe-time';\nimport { CookieSettingsTrigger } from '@/components/cookie-settings-trigger';

const columns: Array<{ title: string; links: Array<{ href: string; label: string }> }> = [
  {
    title: 'Product',
    links: [
      { href: '/features', label: 'Platform' },
      { href: '/pricing', label: 'Pricing' },
      { href: '/free-tools', label: 'Free tools' },
      { href: '/signup', label: 'Start free' },
    ],
  },
  {
    title: 'Free tools',
    links: [
      { href: '/free-tools/content-opportunity-analyzer', label: 'Content opportunity analyzer' },
      { href: '/free-tools/keyword-gap-analyzer', label: 'Keyword gap analyzer' },
      { href: '/free-tools/seo-page-audit', label: 'SEO page audit' },
    ],
  },
  {
    title: 'Learn',
    links: [
      { href: '/guides', label: 'Guides' },
      { href: '/compare', label: 'Comparisons' },
      { href: '/methodology', label: 'Methodology' },
      { href: '/about', label: 'About BlogPilot' },
      { href: '/faq', label: 'FAQ' },
    ],
  },
  {
    title: 'Account',
    links: [
      { href: '/login', label: 'Log in' },
      { href: '/signup', label: 'Create account' },
      { href: '/contact', label: 'Contact support' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { href: '/terms', label: 'Terms of service' },
      { href: '/privacy', label: 'Privacy policy' },
      { href: '/cookies', label: 'Cookie policy' },\n      { href: '/refund-policy', label: 'Refund policy' },
    ],
  },
];

/** Public footer for marketing, free-tools, and legal pages. */
export function SiteFooter() {
  // Hydration-safe: server + first paint render the same frozen year.
  const currentYear = useCurrentYear(new Date().getFullYear());
  return (
    <footer className="site-footer relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-[radial-gradient(40rem_15rem_at_82%_0%,rgba(196,150,92,.10),transparent_70%)]"
        aria-hidden="true"
      />
      <div className="relative mx-auto grid max-w-[1280px] gap-10 px-5 py-14 sm:px-8 lg:px-10 sm:grid-cols-2 lg:grid-cols-[1.35fr_repeat(5,1fr)] lg:gap-10" data-reveal>
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="BlogPilot home"
          >
            <span className="font-display text-[22px] font-semibold leading-none tracking-[-0.045em] text-[#14171A]">
              BlogPilot<span className="text-[#8F5A14]">.</span>
            </span>
          </Link>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-[#4A504C]">
            The AI growth engine for publishers: research, write, optimize, publish, and
            monetize — from one workspace
          </p>
          <Link
            href="/signup"
            data-magnetic="6"
            className="site-action mt-6"
          >
            Start free
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
        {columns.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <p className="site-kicker text-[#8F5A14]">{col.title}</p>
            <ul className="mt-4 space-y-2.5">
              {col.links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="site-footer__link inline-flex text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="relative border-t border-[#D6D0C0]">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-5 sm:px-8 lg:px-10">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[#75736A]">
            © {currentYear} BlogPilot AI — All rights reserved
          </p>
          <nav aria-label="Legal" className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <Link href="/privacy" className="site-footer__link font-mono text-[10px] font-medium uppercase tracking-[0.16em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Privacy</Link>
            <Link href="/terms" className="site-footer__link font-mono text-[10px] font-medium uppercase tracking-[0.16em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Terms</Link>
            <Link href="/cookies" className="site-footer__link font-mono text-[10px] font-medium uppercase tracking-[0.16em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Cookies</Link>\n            <Link href="/refund-policy" className="site-footer__link font-mono text-[10px] font-medium uppercase tracking-[0.16em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Refunds</Link>\n            <CookieSettingsTrigger className="site-footer__link font-mono text-[10px] font-medium uppercase tracking-[0.16em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </nav>
        </div>
      </div>
    </footer>
  );
}
