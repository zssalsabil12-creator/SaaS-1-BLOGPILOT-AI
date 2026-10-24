# AI Provider Secrets & Rotation — Production Runbook

## The primary provider no longer needs manual rotation

The app's PRIMARY AI provider is **Cloudflare Workers AI**, reached through a
dedicated Cloudflare Worker (`/workers/ai-worker`) that uses the `env.AI`
binding. Because the binding is an account-level trust relationship, there is
**no third-party API key that can expire or need manual rotation** in the app
for the primary path. The only secret is the app→worker shared token
(`AI_CLOUDFLARE_WORKER_TOKEN`), which **you** mint and which never expires on a
provider's timeline — rotating it is purely a discretionary security action,
not a response to an expiry.

Remaining expiring keys (Gemini `GEMINI_API_KEY`, Groq `GROQ_API_KEY`) are
**automatic fallback / legacy** providers. Their loss never takes the app down:
the self-healing layer skips a dead provider and routes to a healthy one, and
re-aligns automatically when a key is replaced. OpenRouter
(`OPENROUTER_API_KEY`) is the final free-tier fallback.

## What the application does and does not do

**The application never creates, renews, or auto-rotates provider API keys.**
It only reads the currently active secret server-side and uses it — safely,
without ever exposing it.

Rotation of the *fallback/legacy* keys is an **external operational
procedure**; the app is built so that it requires **no code changes and no
restarts**:

- All provider calls flow through a single provider-agnostic layer
  (`src/lib/ai/`). The orchestrator reads config from environment variables.
- Per-provider keys are read fresh each request via `process.env` in each
  adapter (`src/lib/ai/providers/*.ts`), so replacing a value in the secret
  manager takes effect on the next request.
- `GET /api/health/ai` (authenticated) reports only coarse statuses:
  `configured` | `not_configured` | `invalid` | `temporarily_unavailable`.
  It never returns keys, version values, or auth headers.

## Supported secret backends (for the fallback / legacy keys)

| Backend | How to rotate |
|---|---|
| **Vercel Environment Variables** (default) | Update `GROQ_API_KEY` (or `GEMINI_API_KEY`) in Project → Settings → Environment Variables, then redeploy (or use the Vercel REST API for zero-downtime updates on serverless functions). |
| **Google Cloud Secret Manager** | Add a new *version* to the secret; point the alias used by the app at the new version. |
| **AWS Secrets Manager / Doppler / Infisical** | Same pattern: create new version → validate → shift alias → revoke old. |

## Rotation procedure — Cloudflare primary (shared token)

The app→worker token (`AI_CLOUDFLARE_WORKER_TOKEN`) is minted by you and stored
in the Worker as a secret (`AI_WORKER_TOKEN`) plus in the app env. To rotate:

1. Generate a new token:
   `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`.
2. Update the Worker secret:
   `npx wrangler secret put AI_WORKER_TOKEN` (in `/workers/ai-worker`).
3. Update `AI_CLOUDFLARE_WORKER_TOKEN` in the app env.
4. Verify with `GET /api/health/ai` → expect `providers.cloudflare === "configured"`.

## Rotation procedure — fallback / legacy keys (zero downtime)

1. **Create** a new valid key (Groq console / Google AI Studio). Do not
   share it or commit it.
2. **Store** it as a NEW version of the secret (never overwrite in place).
3. Optionally set `GEMINI_API_KEY_VERSION` (e.g. `"7"`) to label the active
   Gemini version (surfaced non-secretly by `/api/health/ai`).
4. **Validate** before switching traffic: call `GET /api/health/ai` with the
   new version staged; expect the corresponding provider to report `configured`.
5. **Switch**: shift the alias / update the env var. The adapter reads it fresh
   each request — no restart needed.
6. **Verify** with a real generation (or `/api/health/ai`).
7. **Safety window**: keep the previous version for 24–48 h for instant rollback.
8. **Revoke** the old key only after step 6 succeeds and the window closes.

## Security invariants

- Keys/tokens exist only in server-side environment/secret storage.
- They are never sent to the browser, never embedded in client bundles
  (nothing sensitive is prefixed `NEXT_PUBLIC_`), never returned by any API
  response, and never logged — error paths log messages only.
- `/api/health/ai` is authenticated and rate-limited; its responses contain
  status words and the optional version label only.

## Self-healing provider failover (no manual steps to stay functional)

Since fallback keys can only be minted inside provider dashboards, the app
cannot re-mint them — but it **stays fully functional even when a provider is
down, and re-aligns automatically when it recovers**.

Implemented across `src/lib/ai/` (`health.ts`, `orchestrator.ts`) and the
`src/lib/gemini.ts` facade:

- **Health-gated routing.** Every generation consults the in-memory health
  cache first. A provider recently detected as *invalid*, *quota exhausted*, or
  *unreachable* is skipped entirely on the next request — no wasted timeouts.
- **Automatic failover.** Cloudflare (primary) → Groq → OpenRouter → Gemini.
  Per-call success refreshes the provider's health to `configured`.
- **Automatic recovery.** Down-provider health is cached for a bounded window
  (`AI_HEALTH_OK_TTL_SEC` / `AI_HEALTH_BAD_TTL_SEC`, defaults 300 s / 600 s).
  When the cooldown expires, the next request probes that provider again — if
  you replaced a key (or the provider recovered), routing switches back with
  zero restarts, zero redeploys, zero code changes.
- **Observability.** `GET /api/health/ai` probes every provider and returns
  `{ ai, providers: { cloudflare, groq, openrouter, gemini } }`. Polling it also
  keeps the health cache warm.
