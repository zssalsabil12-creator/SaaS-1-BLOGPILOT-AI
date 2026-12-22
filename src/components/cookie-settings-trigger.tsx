'use client';

import type { ReactNode } from 'react';

export function CookieSettingsTrigger({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      className={className || 'text-sm font-semibold underline underline-offset-4'}
      onClick={() => window.dispatchEvent(new Event('bp:open-cookie-settings'))}
    >
      {children || 'Cookie settings'}
    </button>
  );
}
