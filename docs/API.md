# BlogPilot AI — API Contracts (internal)

Base: same origin. Auth: session cookie or `Authorization: Bearer <session>`.
Cron/maintenance: `Authorization: Bearer $CRON_SECRET`. All POST bodies are
JSON with Zod validation; errors are `{ ok: false, error }` (never stacks).

## Dashboard data (all tenant-scoped by session user)

| Route | Purpose |
|---|---|
| `GET /api/growth/command?siteId=` | Command Center metrics (trust-labeled) + 3-item plan + freshness |
| `GET /api/growth/activation?ref=` | Derived activation funnel (signup→site→GSC→opp→action→publish→click→revenue) |
| `GET /api/growth/opportunities?status=&category=&sort=&limit=&siteId=` | Ranked queue (existing priority engine) |
| `POST /api/growth/opportunities/[id]/action` | seen/start/snooze/dismiss/complete (manager+ in workspaces) |
| `GET /api/search?q=` | Workspace search: articles, opportunities, competitors, campaigns, sites, keywords (≥2 chars, bounded) |
| `GET /api/sites/overview` | Per-site health (8 areas) + portfolio totals, per-currency revenue |
| `GET /api/usage` | Plan, credits, sites, opportunities, GSC, AI usage, autopilot runs |
| `GET /api/integrations` | GSC / publishing / billing / SERP / affiliate health (presence only, no secrets) |

## Agency (workspace RBAC: owner > admin > manager > viewer, server-enforced)

| Route | Purpose | Min role |
|---|---|---|
| `GET/POST /api/agency/workspaces` | List / create (agency plan, ≤5 owned) | owner (create) |
| `GET/PATCH /api/agency/workspaces/[id]` | Detail incl. members/clients/unassigned pool; brand settings | viewer / admin |
| `GET/POST /api/agency/clients` | List / create client | viewer / admin |
| `PATCH/DELETE /api/agency/clients/[id]` | Rename / delete (sites unassigned, preserved) | admin |
| `POST/DELETE /api/agency/clients/[id]/sites` | Assign / unassign owner site (foreign sites 404) | manager |
| `GET/POST /api/agency/members` | Pending invites / invite (no escalation, plan-gated) | admin |
| `PATCH/DELETE /api/agency/members/[id]` | Role change / remove (owner immutable; self-leave allowed) | admin |
| `POST /api/agency/invites/accept` | Consume one-time expiring token → membership | signed-in user |
| `GET /api/agency/reports/client?workspaceId=&clientId?&windowDays=` | Deterministic client report (trust-labeled, client-safe) | viewer |

Tenancy: personal sites resolve to the caller; workspace sites resolve to the
workspace owner with role gates. Members never see personal rows
(`memberSiteIds` constraint + attributed-only revenue).

## Autopilot / growth / publishing (RBAC-patched in Phase 11)

Articles list/create/get/patch/delete, publish, opportunity action, autopilot
run, monetization/recovery/AI-visibility applies, competitors list/create now
resolve effective tenancy (`authorizeSite`/`authorizeArticle`/
`authorizeOpportunity`). Mutations need manager+; reads viewer+.

Entitlements (`src/lib/entitlements.ts`, server-side): `canConnectSite`
(maxSites + suspended), `canUseAutopilot` (L2/L3 need active subscription),
`canPublish` (suspended blocked), `canPublishAutomatically` (plan flag),
`canInviteTeam` (pro/agency), `canUseAgencyMode` (agency),
`canUseAdvancedReports` (pro/agency).

## Free tools + funnel

| Route | Purpose |
|---|---|
| `POST /api/free-tools/event` | Anonymous funnel events (slug allowlist, rate-limited, no PII) |
| `/signup?from=tool-<slug>` | Contextual signup banner + seed handoff + ref journey |
| `/invite/<token>` | One-time invitation acceptance page |

## Maintenance (CRON_SECRET)

| Route | Schedule | Purpose |
|---|---|---|
| `GET /api/gsc/sync/cron` | `0 3 * * *` | GSC snapshots (120-day prune inside sync) |
| `GET /api/growth/autopilot/cron` | `0 4 * * *` | L3 runs (locks, plan gates); `?siteId=` targeted |
| `GET /api/maintenance/prune?days=` | `0 5 1 * *` | Prune ToolEvent ≥ days (default 90). NEVER touches revenue/content/GSC/audit |

## Conventions

- Rate limits: `RATE_LIMITS.auth` (authed), stricter login/public buckets.
- Idempotency: publish `executionId` replay; autopilot `execKey` claims;
  invitation single-consume; credit ledger atomic decrement + refund.
- Trust labels: `Verified` (observed money/clicks), `Estimated` (labeled
  bands), `Readiness signal` (AI visibility), `Observed` (GSC/clicks).
- Deep links: `/dashboard?tab=<stable-id>&opportunity|article|campaign|
  keyword|competitor|seed=` — see `src/lib/deep-links.ts`.
