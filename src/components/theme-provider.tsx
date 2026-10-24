'use client';

import { ThemeProvider as NextThemesProvider } from 'next-themes';
import type { ThemeProviderProps } from 'next-themes';

/**
 * Guard against a known false-positive dev warning from next-themes 0.4.6:
 *
 *   "Encountered a script tag while rendering React component. Scripts inside
 *   React components are never executed when rendering on the client..."
 *
 * Why it happens: next-themes injects its anti-FOUC inline `<script>` with
 * `React.createElement('script', ...)`. That script runs correctly during SSR
 * (React executes inline scripts in server HTML), so the theme mechanism
 * works — but React 19 logs the warning whenever it CREATES a script element
 * client-side, which happens here after any hydration recovery (e.g. the
 * "tree will be regenerated on the client" path) because the whole tree —
 * including next-themes' script — is re-rendered on the client. Upstream is
 * unmaintained (no release since Mar 2025; 1.0.0-beta still renders the
 * script), so we silence ONLY this exact message, dev-only.
 *
 * This is NOT a general console.error filter: every other error still passes
 * through untouched. It is scoped, documented, and removes itself in prod.
 * If next-themes ships a fix, delete this block.
 */
if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined') {
  const originalError = console.error;
  console.error = (...args: unknown[]) => {
    const first = args[0];
    if (
      typeof first === 'string' &&
      first.includes('Encountered a script tag while rendering React component')
    ) {
      return; // known next-themes 0.4.6 false positive — see block comment above
    }
    originalError.apply(console, args);
  };
}

export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="light"
      enableSystem={false}
      /* Light-only. BlogPilot is used at a desk, in daylight, beside a window
         for hours at a stretch; the paper world is not a preference the user
         gets to trade away. `themes={['light']}` also coerces a stale
         `localStorage.theme === 'dark'` left by an older build back to light
         on the first paint, which is the only guard that actually holds
         against an upgrade. The `dark` variant in globals.css compiles to a
         selector that can never match, so the ~330 `dark:` utilities still in
         call sites are inert rather than broken. */
      themes={['light']}
      {...props}
    >
      {children}
    </NextThemesProvider>
  );
}
