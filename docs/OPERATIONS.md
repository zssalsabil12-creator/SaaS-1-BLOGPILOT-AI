# Operations: Backup, Recovery, Rollback, Environments, Support

## Production environment matrix

| Capability | Local | Preview | Production |
|---|---|---|---|
| Database | SQLite file (`prisma/dev.db`) | Provider Postgres (see below) | Postgres via `DATABASE_URL` |
| AI | Real keys if configured, else deterministic fallbacks | Same as production if env set | Gemini/OpenRouter/Groq/Cloudflare by `AI_*` env; budgets enforced in code |
| GSC | Real OAuth if connected | Real | Real; daily cron 03:00 |
| SERP | Real keys if configured | Same | `SERPAPI_API_KEY` / `SERPER_API_KEY`; bounded + cached |
| Billing | Test/stub providers | Provider test modes | Live provider keys + webhook secrets; see Billing row |
| Publishing | Webhook/Custom safe; WP/Blogger need real creds | Real if configured | Real credentials, encrypted at rest |
| Autopilot | Full loop, manual trigger | Same | Same + daily cron 04:00 (L3 opt-in only) |
| Monitoring | stdout logs | Vercel logs | Vercel logs + DB status fields (no external platform — see below) |
| Cron | Manual invocation | Vercel cron (preview branches: prod crons do NOT run) | Vercel cron 03:00/03:30/04:00/monthly |
| Rate limiting | In-memory, single instance | Same | Redis (`RATE_LIMIT_DRIVER=redis` + Upstash env) for exact multi-instance limits; memory otherwise (approximate, fail-open except AI spend which fails closed) |

No secrets in this document. Configure via environment only (see `.env.example`).

## Backup / recovery

The application itself performs NO backups — the database provider does.

- **SQLite (local dev):** the database is a single file (`prisma/dev.db`). Back up by copying the file while no writes are in flight (stop the server first). Restore by replacing the file.
- **Postgres (production):** use the provider's automated backups (point-in-time recovery where offered) with a documented retention window (recommend ≥7 daily + 4 weekly). Verify restores on a non-production database quarterly — an untested backup is not a backup.
- **What to back up:** the database only. Uploads/blobs: none (content lives in DB rows). Env/secrets: provider secret store, never the repo.
- **Migration rollback:** Prisma migrations are forward-only. To roll back app code, redeploy the previous build (`vercel --prod` on the prior deployment, or re-run the previous standalone bundle). To roll back schema, restore the database backup first, then deploy the matching build — never run `prisma migrate reset` or `db push --accept-data-loss` against production (CI runs only `db:check:schema` + `migrate deploy`).

## Deployment rollback

1. Application: redeploy the previous known-good deployment (Vercel dashboard → Promote, or re-run its build). Stateless servers make this safe; in-flight cron runs finish or time out (locks expire via TTL/stale-reclaim).
2. Environment config: change the variable back; standalone builds bake `.env` at build time, so rebuild after config changes.
3. Bad feature release: feature flags (`src/lib/flags.ts`: `AGENCY_MODE`, `CLIENT_REPORTS`, `INTEGRATION_CENTER`, `USAGE_CENTER`) switch additive surfaces off without a code rollback.
4. Never roll back the database without restoring from backup (see above).

## Cron reliability

| Job | Schedule | Auth | Lock | Partial runs | Failure signal |
|---|---|---|---|---|---|
| GSC sync | `0 3 * * *` | CRON_SECRET ≥16, else 503 | Per-site rows (20h freshness gate), oldest-first rotation | Explicit `status: partial` + `sitesSkipped` + reason when the 5-site cap bites | `gscLastSyncStatus: error` + `gscLastError` per site |
| Growth detection | `30 3 * * *` | Same (else 503) | Upsert-by-key idempotent; P2002 create-race falls back to refresh | Explicit `status: partial` + `sitesSkipped` + totals when the 5-site cap bites | Per-site `ok: false` + error in results; next tick retries via rotation |
| Autopilot | `0 4 * * *` | Same | `ProcessedEvent` claim per site (stale reclaim 30m) | Per-site results array; locked sites report `locked: true` | `autopilot-run-finished` rows + circuit-breaker pause + `autopilot-circuit-open` activity |
| Prune | `0 5 1 * *` | Same | Hourly bucket (1 run effective) | N/A (single delete) | Non-200 response payload |

Cron never silently fails: every run returns per-site outcomes, and failures land on durable rows (site status fields, activity log), not just stdout.

## Monitoring (no external platform)

Structured logs are the monitoring integration point: `logError(scope, err, context)` / `logEvent(...)` in `src/lib/observability.ts` emit single-line JSON (route, operation, user/site/workspace/execution ids, provider, category) with secret-shaped keys redacted. In production, ship stdout to any collector (Vercel Log Drains → your SIEM). Suggested alerts on log patterns:

- `scope: stripe|paddle|paypal` + level error, repeated → payment webhook failure
- `gscLastSyncStatus: error` persisting 48h → GSC outage
- `action: autopilot-circuit-open` → autopilot paused, needs review
- `scope: publish` errors spiking → publishing outage
- `freeAiDaily` 429 spike → AI budget pressure or abuse

## Support operations (minimal runbook)

- **Failed payment:** find user → check `Subscription.status` + `CreditTransaction(reason: plan_purchase|refund)` + `RefundReview` rows → reconcile via provider dashboard → resolve the review row (no money moves on resolve).
- **GSC failure:** site row shows `gscLastSyncStatus/error`; user reconnects Google (OAuth flow re-issues tokens); manual Sync retries; 20h gate prevents stampedes.
- **Publishing failure:** article keeps status + `lastPublishExecutionId`; retry with the SAME executionId replays idempotently (no duplicate posts); quality-gate 422s name the failing checks.
- **Autopilot failure:** `autopilot-exec:*` activity rows carry verification notes; 3 consecutive failures pause the site (circuit) with reason; resume re-arms.
- **Refund reconciliation:** `RefundReview` pending rows (PayPal auto-created, others via support) → verify at provider → resolve applied/rejected. Clawbacks happen once at record time, clamped at zero.
- **Account deletion requests:** self-serve at Billing → Danger zone (email + password confirm). Manual requests: verify ownership via the account email, then guide the user through self-serve (never delete on their behalf without written confirmation). Financial rows go with the account — export revenue first.
