import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { SITE_NAME } from '@/lib/site';

export default function NotFound() {
  return (
    <div className="site-hero-mesh flex min-h-[62vh] flex-col items-center justify-center px-4 text-center">
      <p className="font-story text-[clamp(4.5rem,12vw,7rem)] font-medium leading-none tracking-[-0.06em] text-[#1D4B37]/25">404</p>
      <h1 className="site-h2--sm mt-2 text-[#111614]">Page not found</h1>
      <p className="site-body mt-3 max-w-md text-muted-foreground">
        The page you are looking for doesn&apos;t exist or has been moved on {SITE_NAME}.
      </p>
      <div className="mt-7 flex flex-col items-center gap-3 sm:flex-row">
        <Link
          href="/"
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[#111614] px-6 py-3 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:bg-[#1D4B37]"
        >
          Back to home <ArrowRight className="size-4" />
        </Link>
        <Link
          href="/free-tools"
          className="inline-flex items-center justify-center rounded-full border border-[#E2E3DE] bg-white px-6 py-3 text-sm font-bold text-[#111614] transition hover:-translate-y-0.5 hover:bg-[#F7F7F4]"
        >
          Browse free SEO tools
        </Link>
      </div>
    </div>
  );
}
