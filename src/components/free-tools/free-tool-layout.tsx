import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

interface FreeToolLayoutProps {
  children: React.ReactNode;
  backHref?: string;
  backLabel?: string;
}

export function FreeToolLayout({
  children,
  backHref = '/free-tools',
  backLabel = 'All Free Tools',
}: FreeToolLayoutProps) {
  return (
    <div className="-mx-1 px-1 py-2 md:py-4">
      <Link
        href={backHref}
        className="group mb-6 inline-flex items-center gap-2 rounded-full border border-[#E2E3DE] bg-white/70 px-4 py-2 text-sm font-medium text-[#666B66] backdrop-blur transition hover:-translate-y-0.5 hover:border-[#1D4B37]/35 hover:text-[#111614]"
      >
        <ArrowLeft className="h-4 w-4 transition group-hover:-translate-x-0.5" />
        {backLabel}
      </Link>
      <div data-reveal style={{ '--reveal-y': '18px' } as React.CSSProperties}>
        {children}
      </div>
    </div>
  );
}
