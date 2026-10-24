# BlogPilot AI Worker

A dedicated Cloudflare Workers gateway that is the **primary** AI provider for
BlogPilot. It bridges the Next.js app to **Cloudflare Workers AI** through the
`env.AI` binding — so there is **no third-party API key** that can expire or
need manual rotation. It consumes the account's free **10,000 Neurons/day** pool.

This Worker is deliberately a **restricted proxy**, not an open gateway to
Workers AI: every model call is authenticated, validated, bounded in size, and
time-limited.

## Why this exists

- **Zero third-party key.** `env.AI` is an account trust relationship — no key
  minting, expiry, or rotation in the app for the primary path.
- **Free tier first** (10,000 Neurons/day). Groq and OpenRouter free tiers are
  automatic **fallbacks**, Gemini is the **legacy** fallback.
- **Failover-friendly** for the app: the Worker returns normalized, structured
  errors (429 on quota, 5xx on provider failure, 401 on bad auth, 504 on
  timeout) so the app's orchestrator can pivot to the next healthy provider
  without ever surfacing raw provider errors to users.

## Architecture

```
Next.js app (src/lib/ai/providers/cloudflare.ts)
   │  POST /generate   (non-streaming JSON)
   │  POST /stream     (streaming SSE)
   ▼
this Worker (workers/ai-worker/src/index.ts)
   │  env.AI.run(model, { messages, stream?: true })
   ▼
Cloudflare Workers AI (env.AI binding → free 10,000 Neurons/day)
```

The Worker owns the `env.AI` binding (`wrangler.jsonc` → `"ai": { "binding":
"AI" }`). The Next.js app never touches the Workers AI REST API and never holds
a Workers AI API token — it authenticates to this Worker with a shared Bearer
token instead.

## Directory layout

```
workers/ai-worker/
  src/index.ts        # fetch handler: auth, validation, env.AI.run, errors, SSE
  wrangler.jsonc      # Worker config: name, compatibility, AI binding
  package.json        # wrangler + workers-types devDeps
  .dev.vars.example   # local secret template for `wrangler dev`
  .gitignore          # ignores .dev.vars, node_modules, .wrangler
```

## Setup

```bash
# From this directory (workers/ai-worker)
npm install              # installs wrangler + @cloudflare/workers-types
```

## Local development

```bash
cp .dev.vars.example .dev.vars   # then set AI_WORKER_TOKEN to a long random value
npm run dev                      # starts wrangler dev on http://localhost:8787
```

- The local token **MUST match** `AI_CLOUDFLARE_WORKER_TOKEN` in the Next.js
  app's `.env`.
- Your Cloudflare account must have a free Workers AI plan. Because Workers AI
  has no local simulator, `wrangler dev` opens a remote session and needs you
  to be logged in (`npx wrangler login`).

## Deploy

```bash
# From this directory (workers/ai-worker)
npx wrangler login          # one-time: authenticate wrangler (interactive)
npm run deploy              # = npx wrangler deploy
```

`npm run deploy` with `--dry-run` is a useful smoke test that does not require
login:

```bash
npx wrangler deploy --dry-run
# confirms the bundle + env.AI binding without uploading
```

## Secrets (shared token)

Only one secret in the Worker: `AI_WORKER_TOKEN`. It must equal
`AI_CLOUDFLARE_WORKER_TOKEN` in the Next.js app.

```bash
npx wrangler secret put AI_WORKER_TOKEN
# paste the same random value (e.g. 64 char base64url)
```

Generate one:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

> **Security**: this token is ONLY for Next.js → Worker request auth. It is NOT
> a Workers AI API token. It must never be exposed to the browser, never
> prefixed with `NEXT_PUBLIC_`, never hardcoded, and never printed. Do not
> paste it into chat.

To rotate, set a new value in the Worker **and** in the app — see
`docs/SECRET_ROTATION.md` for the full runbook.

## Endpoint contract

All requests require `Authorization: Bearer <AI_CLOUDFLARE_WORKER_TOKEN>`.

### `GET /health`

Reachability check — verifies the binding exists, does **not** invoke a model.

```json
{ "ok": true }
```

### `POST /generate` (non-streaming)

Used for structured JSON, schema-validated outputs, and internal AI tasks where
the complete result is required before processing.

| Field | Type | Default | Notes |
|---|---|---|---|
| `model` | string | — | **required**; must be in `ALLOWED_MODELS` |
| `prompt` | string | — | **required**; ≤ 160,000 chars |
| `maxOutputTokens` | number | 1024 | clamped to 1–16,384 |
| `temperature` | number | 0.2 | clamped to 0–2 |

Success:

```json
{ "ok": true, "model": "@cf/zai-org/glm-4.7-flash", "text": "..." }
```

### `POST /stream` (streaming, SSE)

Used for article generation, long-form generation, and long user-visible
rewriting where progressive tokens improve UX.

Request body is identical to `/generate`. Response is
`Content-Type: text/event-stream` of SSE events:

```
data: {"text":"Hello"}
data: {"text":" world"}
data: [DONE]
```

The app's Cloudflare provider (`src/lib/ai/providers/cloudflare.ts`) parses
these events and re-emits them as an async iterable (`generateStream`).

### Errors (both endpoints)

Normalized so the app can fail over without leaking internals:

| code | HTTP | Meaning |
|---|---|---|
| `unauthorized` | 401 | bad/missing Bearer token |
| `invalid_request` | 400 | malformed body / prompt / model |
| `invalid_request` (prompt too large) | 413 | prompt over limit |
| `rate_limited` | 429 | Neurons/quota exhausted → **fall back** |
| `empty_response` | 502 | model returned nothing |
| `provider_error` | 502 | `env.AI.run` failed → **fall back** |
| `timeout` | 504 | model took > 55 s → **fall back** |
| `binding_missing` | 503 | AI binding not configured |

The app's orchestrator (`src/lib/ai/orchestrator.ts`) treats 429/5xx/timeout as
transient and pivots through the fallback ladder automatically. Client errors
(401/400/413) are surfaced immediately and never burn a fallback.

## Streaming in the app

- `generateStream` on the Cloudflare provider, surfaced via
  `generateTextStream` on the facade (`src/lib/gemini.ts`).
- Long-form/article generation should use streaming.
- Structured JSON / schema-validated tasks should stay **non-streaming**
  (`generateText`). Do not force streaming on every request — Cloudflare's
  `POST /stream` is only used when the caller opts into `generateTextStream`.

## Model parity

`ALLOWED_MODELS` in `src/index.ts` **must stay in sync** with the Cloudflare
model ladder in `src/lib/ai/config.ts` (`AI_CLOUDFLARE_MODELS`), otherwise the
app will send a model the Worker rejects. Keep both as:

- `@cf/zai-org/glm-4.7-flash` (preferred — fast, free-eligible, 131K ctx)
- `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (quality)
- `@cf/meta/llama-3.2-3b-instruct` (fast/cheap for small work)

> Verify current availability against the official catalog before changing:
> https://developers.cloudflare.com/workers-ai/models/

## Failover

Cloudflare is the primary in the app's orchestrator. The worker maps transient
failures (429, 502, 504) so the app falls through to the next Cloudflare model,
then **Groq → OpenRouter → Gemini**, according to
`src/lib/ai/config.ts`. No uncontrolled retries are introduced; the orchestrator
bounds retries and latency. A single logical generation is billed **one credit**
regardless of how many providers were tried.

## Production configuration (app side)

Set these server-only variables in the hosting provider's secret manager (never
`NEXT_PUBLIC_`):

| Variable | Value |
|---|---|
| `AI_CLOUDFLARE_WORKER_URL` | `https://blogpilot-ai-worker.<your-subdomain>.workers.dev` |
| `AI_CLOUDFLARE_WORKER_TOKEN` | the exact same value as the `AI_WORKER_TOKEN` Worker secret |

## Troubleshooting

- **`You are not authenticated` on deploy** → run `npx wrangler login` once.
- **`env.AI` binding missing / 503** → confirm `"ai": { "binding": "AI" }` is in
  `wrangler.jsonc` and there is a free Workers AI plan on the account.
- **429 / rate_limited** → daily free 10,000 Neurons exhausted; the app fails
  over to Groq/OpenRouter/Gemini automatically. Do not bypass quotas.
- **401 unauthorized** → `AI_WORKER_TOKEN` (Worker secret) does not match
  `AI_CLOUDFLARE_WORKER_TOKEN` (app env).
- **Model not allowed / 400** → the requested model is not in `ALLOWED_MODELS`;
  keep it in parity with `src/lib/ai/config.ts`.
- **Model 404 / unavailable** → that catalog model may have been
  retired/deprecated; verify against the official model list and update both
  ladders together.
