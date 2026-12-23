# Production Deployment Guide

This guide covers deploying BlogPilot AI to production with a PostgreSQL database (Supabase used as the example, any Postgres works).

---

## 1. Database (PostgreSQL)

The app ships with a committed Prisma migration history that works on any Postgres 14+ instance.

### Option A — Supabase

1. Create a project at https://supabase.com/dashboard
2. Open **SQL Editor** and paste the full contents of
   [`prisma/migrations/20240101000000_init/migration.sql`](../prisma/migrations/20240101000000_init/migration.sql)
   (or apply it with `psql -f`). This creates every table, index, and foreign key.
3. Copy the connection string from **Project Settings → Database → Connection string (URI)**.
   Use the **pooled** connection (port `6543`) for serverless/Vercel deployments.

### Option B — Any other Postgres

Apply the same migration file with your tool of choice:

```bash
psql "$DATABASE_URL" -f prisma/migrations/20240101000000_init/migration.sql
```

Or let Prisma manage it directly:

```bash
DATABASE_URL="postgresql://..." npm run db:migrate:deploy
```

### Optional: Row-Level Security

If you use Supabase and want to block direct access from the public anon key,
enable RLS after applying the migration:

```sql
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Article" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Subscription" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CreditTransaction" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StoredCredential" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RevokedSession" ENABLE ROW LEVEL SECURITY;
-- repeat for remaining tables; no policies are added, so only the
-- direct connection string used by Prisma (service role) can read/write.
```

> The Next.js app talks to Postgres via Prisma using the privileged connection
> string, which bypasses RLS by design.

### How the schema is maintained

- **Development** uses SQLite via `prisma/schema.prisma` + `npm run db:push`.
- **Production** uses PostgreSQL. The Postgres variant is generated from the
  SQLite schema by `node scripts/make-postgres-schema.mjs` (writes
  `prisma/schema.postgres.prisma`), then diffed into SQL with:

  ```bash
  DATABASE_URL="postgresql://user:pass@localhost:5432/blogpilot" \
    npx prisma migrate diff --from-empty \
      --to-schema-datamodel prisma/schema.postgres.prisma --script
  ```

- The Prisma client itself auto-detects the provider from `DATABASE_URL`
  (`scripts/prisma-generate.mjs`), so no code changes are needed between dev
  and prod.

If you change `prisma/schema.prisma`, regenerate both artifacts:

```bash
node scripts/make-postgres-schema.mjs
# regenerate the migration SQL as shown above and commit it
```

---

## 2. Environment Variables

Copy `.env.example` and fill in the values in your hosting provider's dashboard.

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | **Yes** | Postgres connection string |
| `AUTH_SECRET` | **Yes** | HMAC secret for session cookies. Generate: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
| `ENCRYPTION_KEY` | Yes* | AES-256-GCM key for stored credentials (*required once users save WordPress/Shopify/affiliate credentials) |
| `APP_URL` | **Yes for billing** | Canonical public HTTPS origin used by Polar Checkout/Customer Portal redirects (for example `https://blogpilotai.netlify.app`) |
| `NEXT_PUBLIC_APP_URL` | Recommended | Public URL, used for Open Graph metadata |
| `GEMINI_API_KEY` | For AI features | Primary provider. Falls back to OpenRouter when set, then to a clear error response |
| `OPENROUTER_API_KEY` | AI failover | Used automatically when every Gemini model is quota-blocked (needs credits at openrouter.ai/credits) |
| `SERPAPI_API_KEY` | Optional | Falls back to DuckDuckGo scraping |
| `POLAR_ACCESS_TOKEN` / `POLAR_WEBHOOK_SECRET` / `POLAR_PRODUCT_ID_*` | Required for new card subscriptions | Polar-hosted Checkout Sessions and Customer Portal; raw Standard Webhooks signature verification. New checkout returns 503 when unconfigured (no bypass) |
| `POLAR_ENV` / `POLAR_API_VERSION` | Required configuration | Use `production` with live credentials and pin API `2026-10` |
| `PADDLE_API_KEY` / `PADDLE_WEBHOOK_SECRET` | Legacy accounts only | Keep only while existing Paddle subscriptions require cancellation or reconciliation; new Paddle checkout is disabled |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` / price IDs | Legacy/other integration | Not used by the current subscription UI |
| `PAYPAL_*`, `AIRTM_*`, `PAYEER_*` | For those gateways | All webhooks are signature-verified and idempotent |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` | Recommended | Shared rate-limit + cache store for multi-instance deploys |

### Rate limiting & caching in production

Both subsystems support two drivers selected automatically:

- **memory** (default) — per-process; correct for single-instance deploys.
- **redis** — any Upstash-REST-compatible endpoint; required when running more
  than one server instance so limits and caches are shared.

Redis is chosen automatically in production when `UPSTASH_REDIS_REST_URL` +
`UPSTASH_REDIS_REST_TOKEN` are set (aliases `REDIS_REST_URL`/`REDIS_REST_TOKEN`
also work). Force a driver explicitly with `RATE_LIMIT_DRIVER=memory|redis` and
`CACHE_DRIVER=memory|redis`. If Redis is unreachable the limiter fails open and
the cache misses gracefully — requests are never dropped because of cache
infrastructure.

Cache TTLs are tunable: `SERP_CACHE_TTL_SEC` (default 900),
`SNAPSHOT_CACHE_TTL_SEC` (1800), `AI_REC_CACHE_TTL_SEC` (86400).

---

## 3. Deploy

### Vercel (recommended)

1. Push the repo to GitHub and import it into Vercel.
2. Set all environment variables from the table above.
3. Deploy — `vercel.json` already configures the build command
   (`next build && node scripts/copy-build-output.js`) and security headers.
4. Register webhook endpoints:
   - Polar: `https://your-app.vercel.app/api/polar/webhook` (Raw payload; API version `2026-10`; copy the generated signing secret into `POLAR_WEBHOOK_SECRET` and redeploy)
   - Stripe: `https://your-app.vercel.app/api/stripe/webhook`
   - PayPal: `https://your-app.vercel.app/api/paypal/webhook`
   - Airtm/Payeer: their respective callback URLs

### Self-hosted (standalone)

```bash
npm run build
DATABASE_URL="postgresql://..." AUTH_SECRET="..." PORT=3000 \
  node .next/standalone/server.js
```

Serve behind a TLS-terminating reverse proxy (nginx/Caddy). Session cookies are
issued with `Secure` in production, so HTTPS is effectively mandatory for login.

### Scheduled GSC snapshot sync

Historical Search Console snapshots power trend detection. Two supported setups:

**Vercel (automatic).** `vercel.json` already declares a daily `03:00` cron for
`GET /api/gsc/sync/cron`. Set `CRON_SECRET` (≥16 chars) in project env vars —
Vercel sends it automatically on cron invocations and the route rejects anything
else with 403. Without the secret the route returns 503 and only manual sync
works. Each run covers at most 5 stale sites (oldest first) to stay inside the
60s serverless window; the fleet rotates across days.

**Self-hosted (system cron).** No in-process scheduler ships by design — use the
OS scheduler against the protected endpoint:

```cron
# Daily 03:00 — replace APP_ORIGIN and $CRON_SECRET (same value as env)
0 3 * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://APP_ORIGIN/api/gsc/sync/cron
```

Manual fallback always works: Connected Sites → per-site “Sync now” (bounded
28-day backfill, 5/hour/user budget, 6h cooldown). Dashboard reads snapshots
only and never triggers external syncs.

---

## 4. Post-deploy checklist

1. `GET /api/health` returns `200` and reports every env var as configured.
2. `GET /api/health/ai` (logged in) reports `{"ai":"configured"}`.
3. Register an account at `/signup` and confirm the session cookie works.
4. Log out, then revisit `/dashboard` — you must be redirected to `/login`
   (server-side session revocation).
5. Before enabling paid sales, test a complete Polar subscription in the Polar Sandbox using Sandbox credentials and Sandbox product IDs: checkout → signed webhook → correct plan activation → credits granted exactly once. Then redeliver the same `order.paid` event from Polar's Deliveries log and verify that no duplicate credits are granted.
6. Run the E2E suites against the deployed URL:
   ```bash
   node scripts/e2e-test.mjs https://your-app.vercel.app
   # Verify the Polar Sandbox endpoint from its Deliveries log and test a paid order before enabling Production sales
   node scripts/stripe-webhook-test.mjs https://your-app.vercel.app
   node scripts/free-tools-smoke.mjs https://your-app.vercel.app
   node scripts/concurrent-generate-test.mjs https://your-app.vercel.app
   ```
