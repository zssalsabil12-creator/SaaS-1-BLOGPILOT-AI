# AGENTS.md — BlogPilot AI

> This file contains **mandatory rules** for any AI coding agent (opencode, Copilot, Cursor, Claude, etc.)
> working on this codebase. Violating these rules will produce bugs that are hard to trace.

---

## Project Overview

- **Framework:** Next.js 16 (App Router) — NOT Pages Router, NOT Nuxt
- **Language:** TypeScript (strict mode in tsconfig)
- **Styling:** Tailwind CSS v4 + shadcn/ui (New York style)
- **State:** Zustand (`src/lib/store.ts`) — NOT Redux
- **Database:** Prisma + PostgreSQL + Supabase
- **Package Manager:** Bun (primary) / npm (fallback)
- **Path Alias:** `@/*` maps to `./src/*`

---

## RULE 1: NO Manual / Auto-Generated Imports for Core React & Next.js APIs

**NEVER** manually import core hooks or utilities that are either auto-available or have project-specific wrappers. Using the wrong import path is the #1 cause of hydration mismatches and silent bugs.

### FORBIDDEN imports (and what to use instead)

| DO NOT USE | USE INSTEAD | WHY |
|---|---|---|
| `import { useState, useEffect, useRef, ... } from 'react'` | Use them — React hooks ARE imported from 'react' | This is correct for this project. Only forbidden if you try to create your own wrapper module. |
| `import { useRouter } from 'next/router'` | `import { useRouter } from 'next/navigation'` | `next/router` is Pages Router only. This project uses App Router. |
| `import { useParams } from 'next/navigation'` in Server Components | Read params from `props.params` in the page/layout function | Server Components receive params as function arguments, not hooks. |
| `import { useSearchParams } from 'next/navigation'` in Server Components | Use `searchParams` prop in page function, or wrap in a Client Component | `useSearchParams()` requires `Suspense` boundary and is client-only. |
| `import { cookies(), headers() } from 'next/headers'` in Client Components | These are Server-only. Use Route Handlers or Server Actions instead. | Calling server-only functions in Client Components causes build errors. |
| Creating a custom `useFetch()` wrapper that does not use `fetch()` with cache/revalidate options | Use native `fetch()` with Next.js cache options directly | See Rule 3 for the correct pattern. |
| `import prisma from '@/lib/prisma'` in Client Components | Prisma is server-only. Fetch data via API routes or Server Components. | Prisma requires Node.js APIs unavailable in the browser. |

### Import order convention

Always organize imports in this order:
1. React / Next.js core (`react`, `next/*`)
2. Third-party libraries (`@radix-ui/*`, `zustand`, `framer-motion`, etc.)
3. Internal `@/` aliases (`@/components/*`, `@/lib/*`, `@/hooks/*`)
4. Relative imports (`./`, `../`)

---

## RULE 2: Enforce `"use client"` Directive and TypeScript

### Every Client Component MUST have `"use client"` at the top

The `"use client"` directive is the boundary between Server and Client worlds in Next.js App Router. **Omitting it is a critical error.**

**Rule:** Any file that uses ANY of the following MUST start with `"use client"` on line 1:

- `useState`, `useEffect`, `useRef`, `useCallback`, `useMemo`, `useContext`
- `useRouter` (from `next/navigation`)
- `usePathname`, `useSearchParams` (from `next/navigation`)
- Event handlers (`onClick`, `onChange`, `onSubmit`, etc.)
- Browser APIs (`window`, `document`, `localStorage`, etc.)
- `framer-motion` components
- `react-hook-form` hooks
- Zustand `useAppStore` hook

**Rule:** Any page or layout that is a **Server Component** (no `"use client"`) MUST:
- Export `metadata` or a `generateMetadata` function for SEO
- NOT contain any React hooks or browser APIs
- Delegate interactive UI to a child Client Component

### Correct patterns in this project

```tsx
// ✅ CORRECT: Server Component page (src/app/dashboard/page.tsx pattern)
import { Dashboard } from '@/components/dashboard/dashboard';
import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Dashboard' };

export default function DashboardPage() {
  return <Dashboard />;  {/* Client Component */}
}
```

```tsx
// ✅ CORRECT: Client Component (src/components/dashboard/dashboard.tsx pattern)
'use client';

import { useState, useEffect } from 'react';
import { useAppStore } from '@/lib/store';

export function Dashboard() {
  const { user } = useAppStore();
  // ...
}
```

```tsx
// ❌ WRONG: Server Component using hooks without "use client"
import { useState } from 'react';  // Build error!

export default function Page() {
  const [count, setCount] = useState(0);
  return <div>{count}</div>;
}
```

### TypeScript enforcement

- Every component file MUST have a `.tsx` extension (not `.jsx`)
- Every page/layout MUST have explicit return types where non-obvious
- Use `React.ComponentProps<typeof Component>` for forwarded props, NOT manual prop duplication
- NEVER use `any` type — use `unknown` and narrow, or define proper interfaces
- ALL API Route handlers in `src/app/api/` must type their `Request` and `Response`

---

## RULE 3: Data Fetching — Server Components vs Client Components

Data fetching in Next.js App Router has **two correct paths** depending on where the data is needed. Mixing them up causes hydration mismatches, waterfalls, and caching bugs.

### Path A: Server Components (DEFAULT — prefer this)

When data is needed for **initial render** (page content, metadata, SEO), fetch directly in the Server Component:

```tsx
// ✅ Server Component data fetching
async function getArticles() {
  const res = await fetch('https://api.example.com/articles', {
    // Next.js cache options:
    next: { revalidate: 3600 }  // ISR: revalidate every hour
    // OR: cache: 'force-cache'  // Static: build-time only
    // OR: cache: 'no-store'     // Dynamic: always fresh
  });
  if (!res.ok) throw new Error('Failed to fetch articles');
  return res.json();
}

export default async function ArticlesPage() {
  const articles = await getArticles();
  return <ArticleList articles={articles} />;
}
```

**Key rules for Server Component fetching:**
- You CAN call Prisma, read cookies/headers, access server-only code
- You MUST handle errors (try/catch or error boundaries)
- You SHOULD use `next.revalidate` or `cache` option explicitly — never rely on defaults
- You MUST NOT use React hooks — just `await` the data

### Path B: Client Components (interactive / real-time data)

When data is needed based on **user interaction** (clicks, form inputs, polling), fetch in a Client Component with `useEffect` or event handlers:

```tsx
// ✅ Client Component data fetching
'use client';

import { useState, useEffect } from 'react';

export function LiveStats() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchStats() {
      try {
        const res = await fetch('/api/stats');
        const data = await res.json();
        setStats(data);
      } catch (err) {
        console.error('Failed to fetch stats:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchStats();
  }, []);

  if (loading) return <div>Loading...</div>;
  return <div>{/* render stats */}</div>;
}
```

**Key rules for Client Component fetching:**
- You MUST NOT use `fetch()` with `next.revalidate` — those are Server-only options
- You MUST handle loading and error states explicitly
- You SHOULD use AbortController for cleanup in `useEffect`
- You MUST NOT fetch in the component body outside `useEffect` or event handlers
- For complex data needs, prefer Route Handlers (`/api/*`) over external APIs

### FORBIDDEN patterns

| ❌ FORBIDDEN | ✅ DO THIS INSTEAD |
|---|---|
| Fetching data in a Server Component and passing it to a Client Component as a serializable prop | If the Client Component needs the data for interactivity, fetch it client-side OR pass serialized data as a prop from the Server Component |
| Using `getServerSideProps` / `getStaticProps` | These are Pages Router APIs. Use App Router data fetching (above). |
| Fetching in `useEffect` without loading/error states | Always implement `loading`, `error`, and `empty` states |
| Passing non-serializable data (functions, Dates, Map) as props from Server → Client | Only pass plain JSON-serializable data across the Server/Client boundary |
| Calling `fetch()` with `cache: 'no-store'` in Server Components without clear reason | Default to `next: { revalidate: 60 }` and adjust only when needed |

---

## RULE 4: ALWAYS Check Terminal Output Before Writing New Code

**This is a hard rule with zero exceptions.** Before writing ANY new code, fixing ANY bug, or implementing ANY feature:

### Pre-flight checklist (mandatory)

```bash
# Step 1: Check for TypeScript errors
npm run typecheck

# Step 2: Check for ESLint errors
npm run lint

# Step 3: Check for build errors (if typecheck/lint pass)
npm run build
```

### Decision matrix

| Terminal Output | Action |
|---|---|
| `typecheck` passes, `lint` passes | Proceed with your task |
| `typecheck` has errors | FIX ALL TYPE ERRORS before writing new code. The errors may be related to your task. |
| `lint` has errors | FIX ALL LINT ERRORS before writing new code. Read the error message carefully. |
| `build` fails | Read the full error output. The root cause is usually the first error in the chain. Fix it before proceeding. |
| Runtime error in `dev-server.log` or `dev-run.log` | Read the log file FIRST. The error trace tells you exactly what broke. Do NOT guess. |
| Multiple errors | Fix them one at a time, from top to bottom. Each fix may resolve cascading errors. |

### When to re-run checks

- **ALWAYS** after completing a multi-file change
- **ALWAYS** after adding a new component
- **ALWAYS** after modifying API routes
- **ALWAYS** before committing
- **ALWAYS** before asking the user to test

### Log files to check

When the dev server or build fails silently, check these log files:

```
dev-server.log      # Dev server output
dev-server-err.log  # Dev server errors
dev-run.log         # Alternative dev run output
dev-run-err.log     # Alternative dev run errors
build-latest.log    # Last build output
```

### NEVER skip this rule

- Do NOT assume your code is correct because it "looks right"
- Do NOT write more code on top of broken code
- Do NOT ignore warnings — treat them as potential bugs
- If the terminal shows an error, it IS a real error even if you don't understand it yet

---

## Additional Rules

### Component conventions

- Use named exports for components (`export function MyComponent()`), NOT default exports for components
- Use default exports ONLY for page/layout files (required by App Router)
- Place new components in the appropriate subdirectory under `src/components/`
- Use shadcn/ui primitives from `@/components/ui/` — do NOT reinvent UI components
- Use `cn()` from `@/lib/utils` for conditional class merging — do NOT use template literals for classes

### File naming

- Page files: `page.tsx` (lowercase, exact name required by App Router)
- Layout files: `layout.tsx`
- Route Handlers: `route.ts`
- Component files: `kebab-case.tsx` (e.g., `user-profile.tsx`)
- Utility/hook files: `kebab-case.ts` or `kebab-case.tsx`

### API Routes (`src/app/api/`)

- Every Route Handler MUST validate request body/params (use Zod)
- Every Route Handler MUST return proper HTTP status codes
- Use `NextResponse.json()` for responses, NOT raw `Response`
- Handle errors with try/catch and return meaningful error messages
- Do NOT expose internal error details to the client

### Environment variables

- Server-only env vars: accessed via `process.env.VAR_NAME` in Server Components / API Routes
- Client-exposed env vars: MUST be prefixed with `NEXT_PUBLIC_`
- NEVER hardcode API keys or secrets in source code
- NEVER commit `.env` files — use `.env.example` as template

### Git & commits

- Do NOT commit without running `npm run lint` and `npm run typecheck` first
- Write concise commit messages describing what changed
- Do NOT commit `node_modules/`, `.next/`, or `.env` files

---

## RULE 5: Never Set Custom Cache-Control Headers in Development

**Root cause of recurring "stale preview / hydration mismatch" bugs.**

A custom `Cache-Control: public, max-age=31536000, immutable` header on
`/_next/static/(.*)` is **production-only** and MUST stay gated behind
`process.env.NODE_ENV === "production"` in `next.config.ts`.

Why: in `next dev`, chunk filenames are NOT content-hashed. An immutable
year-long cache makes the browser reuse OLD JavaScript chunks against fresh
server-rendered HTML after every code edit. Symptoms (all from one cause):

- React hydration mismatch errors (`A tree hydrated but some attributes of
  the server rendered HTML didn't match`) with class diffs like
  `rounded-md` vs `rounded-lg`
- "My latest changes don't show up in the preview"
- UI reverting to old styles after a reload

Next.js warns about this at startup: `Setting a custom Cache-Control header
can break Next.js development behavior.` — do not ignore or remove that
warning; fix the header gating instead.

**Rules for any agent:**

1. NEVER add a custom `Cache-Control` header that applies in development.
   If long-lived caching is needed, gate it: `if (process.env.NODE_ENV !==
   "production") return [/* dev-safe headers only */]`.
2. NEVER set `immutable` or `max-age > 0` on `/_next/static/(.*)` for dev.
3. When the user reports stale previews or hydration mismatches, check
   `next.config.ts headers()` FIRST before touching component code.
4. After changing `next.config.ts`, the dev server MUST be fully restarted
   AND the preview browser given a hard reload — config changes are not
   hot-reloaded.
5. A `.dev-server.pid` / stale log file does NOT mean the server is running.
   Verify with `netstat -ano | grep :3000` (or the equivalent) before
   assuming, and start `npm run dev` if nothing listens.
6. Run `npm run dev` rather than invoking `next dev` directly. The `predev` hook removes
   the stale `.next` development cache before each preview, keeping server HTML and client
   chunks from different source revisions from being mixed.

### Hydration-safe interactive markup

- Never nest a `<button>` inside a `<Link>`/`<a>` or an `<a>` inside a `<button>`.
- When a button should navigate, use `Button` with `asChild` and put the `Link` inside it.
- Keep time-dependent values in the Server Component and pass the serialized value to a
  Client Component; do not call `new Date()`, `Date.now()`, or `Math.random()` in a
  Client Component's render body.

---

## RULE 6: Script Tags in JSX — Only JSON-LD Is Allowed

**Root cause of the recurring `Encountered a script tag while rendering React
component` console error.** React 19 logs this error for any `<script>` it must
CREATE on the client, and scripts inside components are never executed by React
on the client.

**The one allowed exception: JSON-LD data blocks.** React 19.2 recognizes
`<script type="application/ld+json">` as a data block (`isScriptDataBlock`),
never executes it, and never warns. This is the project-wide pattern for SEO
structured data in layouts/pages:

```tsx
// ✅ ALLOWED: JSON-LD data block (React treats it as inert data)
<script
  type="application/ld+json"
  dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdObject) }}
/>
```

**Everything else is banned in JSX:**

```tsx
// ❌ BANNED: executable/inline scripts in components
<script>...</script>
<script dangerouslySetInnerHTML={{ __html: someJs }} />
<script src="https://third-party.example/widget.js" async />
<script type="module">...</script>
```

Use `next/script` (or a native-DOM injection in an effect) for third-party
scripts. This rule is enforced by the custom ESLint rule
`local/no-raw-script-tag` (in `scripts/eslint-rules/no-raw-script-tag.cjs`) —
ESLint fails the build on violations.

**Known false positive, do NOT re-^debug:** `next-themes@0.4.6` renders its own
anti-FOUC inline `<script>` internally, which triggers the same React warning
AFTER any hydration recovery. The scoped, dev-only filter in
`src/components/theme-provider.tsx` silences exactly that one message. The real
fix for the warning is eliminating the hydration mismatch that forced the
tree regeneration — not touching the theme provider.

---

## RULE 7: Hydration-Safe Time — Never Read the Clock in a Render Body

**Root cause of the recurring `Hydration failed because the server rendered
HTML didn't match the client` error on landing/auth/dashboard pages.** The
server renders with its clock; the browser hydrates with its (different) clock,
timezone, or locale. React discards the entire server tree on mismatch, which
also re-triggers the next-themes script warning above.

**Banned in any component render body (server OR client):**

```tsx
// ❌ All of these differ between server and client hydration:
new Date().getFullYear()      // year boundary: server 2026, client 2027
new Date().getHours()         // time-of-day greetings
Date.now()                    // timestamps, "x ago" labels
new Date().toLocaleDateString()  // locale-dependent output
Math.random()                 // anything random
```

**Required patterns:**

1. **Server Component owns the value.** Compute it there and pass it as a
   serialized prop (`copyrightYear={2026}`, ISO strings — never `Date` objects).

2. **Client Component uses the hydration-safe hooks** in
   `src/hooks/use-hydration-safe-time.ts`:

   ```tsx
   import { useCurrentYear, useTimeGreeting, useTodayFormatted, useHydratedNow } from '@/hooks/use-hydration-safe-time';

   const year = useCurrentYear(new Date().getFullYear());   // footer © year
   const hello = useTimeGreeting('Welcome');                // "Good morning" etc.
   const today = useTodayFormatted('en-US', {...});         // fixed locale only
   const now = useHydratedNow();                            // calendar "today"
   ```

   These hooks use `useSyncExternalStore` with a deterministic server snapshot
   and the live value after hydration — no `useEffect` + `setState` cascades,
   no mismatch.

3. **Fixed locale, always.** Any date formatting rendered on both sides must
   pass an explicit locale (`'en-US'`), never the ambient default.

4. **`Math.random()` in components is banned** (e.g. the shadcn
   `SidebarMenuSkeleton` does this upstream — patch it if it ever renders
   during SSR; prefer deriving pseudo-random-but-stable values from a stable
   input like an id hash).

These rules are enforced by ESLint `react-hooks/purity` (error level in
`eslint.config.mjs`), which flags impure built-ins called during render. Do not
downgrade it. The rule that fixes hydration is the deterministic-first-paint
pattern above; `suppressHydrationWarning` on a wrapping element only silences
the symptom and hides real mismatches, so use it only on leaf nodes rendering
values that are legitimately uncontrollable (e.g. next-themes' class swap on
`<html>`).

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
