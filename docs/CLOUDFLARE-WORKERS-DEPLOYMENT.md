# Cloudflare Workers deployment (OpenNext)

This is the Cloudflare deployment path for the existing Next.js application.
It is separate from the Netlify standalone deployment described in
`DEPLOYMENT.md`.

## Workers Builds settings

Connect this repository to the existing Worker and set the project root to the
repository root. In **Workers & Pages → Worker → Settings → Build**, use:

| Setting | Value |
| --- | --- |
| Build command | `npm run build:cloudflare` |
| Deploy command | `npm run deploy:cloudflare` |
| Preview command (Workers Builds) | `npm run preview:cloudflare` |
| Local preview command (development/CI smoke test) | `npm run preview:cloudflare:local` |
| Node.js build version | `NODE_VERSION=22` |
| Root directory | repository root |

Do not use `bun run build`, `npm run build`, or `npx wrangler deploy` as the
Workers Builds command pair. The normal `build` script generates the Next.js
standalone Node bundle; Cloudflare needs the OpenNext adapter to transform the
Next output into `.open-next/worker.js` and `.open-next/assets`.

The `build:cloudflare` wrapper prepares an isolated build-time SQLite database,
generates the PostgreSQL Prisma client for Workers, and then runs
`opennextjs-cloudflare build`. The separate deploy command deploys that
already-built OpenNext bundle. For Workers Builds Preview Deployments, the
Preview command must invoke Wrangler Preview (`npm run preview:cloudflare`);
the local smoke-test server is intentionally a different script.

Workers Builds settings are stored in Cloudflare, not in `wrangler.jsonc`.
A `build.command` entry in Wrangler configuration is not a substitute for the
Workers Builds Build command.

## Public Preview URL

Worker Preview URLs are separate from the production `workers.dev` URL. The
top-level `preview_urls: true` setting in `wrangler.jsonc` explicitly enables
the Preview host; it does not enable or change the production Worker URL.
Workers Builds creates/updates the Preview for the tracked branch using
`npx wrangler preview`.

The Preview URL has the form
`<preview-name>-<worker-name>.<account-subdomain>.workers.dev`. Cloudflare
adds `X-Robots-Tag: noindex` to `workers.dev` Preview responses. Keep Preview
runtime variables isolated from production; the current preview intentionally
has no production database or payment secrets.

## Environment variables and secrets

Build variables and Worker runtime variables are separate scopes.

- **Build variables:** set `NODE_VERSION=22` and
  `NEXT_PUBLIC_SITE_URL` to the eventual public Cloudflare origin. Add any
  other non-secret values required during static generation.
- **Worker runtime secrets/variables:** configure the production PostgreSQL
  `DATABASE_URL`, `AUTH_SECRET`, `ENCRYPTION_KEY`, `CRON_SECRET`,
  `APP_URL`, and the selected AI, payment, OAuth, publishing, and search
  provider settings from `.env.example`. Keep secret values out of Git and
  out of build logs. Set `APP_URL` and `NEXT_PUBLIC_SITE_URL` to the same
  canonical public origin.

The build wrapper uses temporary local database URLs for Prisma generation;
the real PostgreSQL connection string is needed at runtime. Apply database
migrations separately against the production database with
`npm run db:migrate:deploy`. Do not run database migrations as an automatic
part of every Workers build.

## Database security and migration gate

The current Supabase project uses a server-side Prisma/PostgreSQL data path.
The database audit found the application tables in `public` have RLS disabled,
which Supabase flags for remediation. The same audit verified that the
Supabase `anon` and `authenticated` roles currently have no direct
`SELECT` or `INSERT` table privileges on those application tables. Treat the
RLS finding as a defense-in-depth gap, not as proof that the tables are
currently readable through the public Data API.

Migration
`20261228222257_blogpilot_runtime_rls_and_ai_ledger_access` enables RLS on
the application tables and grants a policy only to the existing server-side
BlogPilot runtime database roles. It deliberately adds no policy for
`anon` or `authenticated`. The migration has **not** been applied to the
production database yet. Before running it, confirm that all listed runtime
roles remain server-only and that each deployed runtime uses one of those
credentials. Never enable RLS on these tables without the corresponding
server-role policies, because that would block the application.

Keep Netlify as the active production host until the Cloudflare Worker has
PostgreSQL, session signing, encryption, AI, and background-worker runtime
settings configured and `/api/health` reports `ready`. The current Netlify
deployment was live and healthy during the Cloudflare preview validation.

## Article-generation background worker

The current article-generation pipeline still dispatches long-running jobs to
the existing Netlify Background Function. On a non-Netlify host, set
`ARTICLE_WORKER_URL` to the full HTTPS endpoint of that function, for example:

`https://blogpilotai.netlify.app/.netlify/functions/ai-generation-background`

Also set the same production `CRON_SECRET` expected by that function. Keep the
Netlify site and its Background Function deployed while this dependency remains.
If Netlify is retired, replace this worker with a Cloudflare-native queue or
workflow before moving article generation fully to Cloudflare. Without this
endpoint, production article generation returns a configuration error before
credit reservation.

## Validation before production cutover

1. Run `npm run db:check:schema` and
   `node scripts/check-cloudflare-config.mjs`.
2. Run `npm run typecheck` and the relevant Vitest suites.
3. Run `npm run build:cloudflare` and confirm
   `.open-next/worker.js` and `.open-next/assets` were created.
4. Run `npm run preview:cloudflare:local` and test public pages, login,
   protected dashboard/API routes, `/api/health`, and an end-to-end background
   article job with a test account.
5. Only then promote the Cloudflare build to production.

**Compatibility caution:** the application uses Next.js 16 `src/proxy.ts`,
which runs on the Node.js runtime. OpenNext Cloudflare 1.20.3+ documents
experimental Node middleware support, and the installed 1.21.2 build emits a
warning for this path; Cloudflare's maintained adapter guide still lists Node.js
middleware as not yet supported. The CI preview smoke test therefore verifies
that the proxy actually protects an otherwise non-existent private API path
and redirects unauthenticated dashboard requests before production cutover.
Do not rely on a successful bundle build alone.
