# Data Retention Policy

What is deleted, kept, or anonymized — no surprises.

## Account deletion (`DELETE /api/account`, self-serve)

Deleted with the user row (Prisma cascade):

| Data | Fate |
|---|---|
| Profile, password hash | Deleted |
| Subscription row | Cancelled locally first (`cancelled`), then deleted with the account. Provider-side recurring billing is NOT touched — cancel at the provider (stated in UI + API response). |
| Connected sites (+ credentials) | Deleted |
| Articles + versions | Deleted |
| Growth opportunities + actions | Deleted |
| GSC snapshots | Deleted |
| Competitors + insights | Deleted |
| Affiliate campaigns/links/clicks | Deleted |
| Revenue events | Deleted with the account. Export first (Revenue tab) — stated in UI. No silent pruning of ACTIVE users ever happens. |
| Credits ledger | Deleted |
| Agent activity / AI usage | Deleted |
| Google OAuth tokens | Deleted (reconnect elsewhere unaffected) |
| Owned workspaces → clients, memberships, invitations | Deleted (workspace cascade) |
| Memberships in others' workspaces | Deleted (member row only; workspace survives) |

Retained (no user link exists):

| Data | Fate |
|---|---|
| ToolEvent (anonymous funnel) | Retained, pruned by age (90d maintenance job) |
| ProcessedEvent (webhook idempotency) | Retained (prevents duplicate processing) |
| RevokedSession rows | Expire by `expiresAt` + opportunistic prune |

Ghost sessions: other-device tokens still verify cryptographically after
deletion, but every tenant query keys off a nonexistent owner — reads return
empty, writes fail closed on FK constraints, and `/me`-class routes 401.
The calling session is revoked explicitly.

## Routine retention (no deletion request needed)

| Data | Policy | Mechanism |
|---|---|---|
| GSC snapshots | 120 days, per site | Pruned inside GSC sync |
| ToolEvent | 90 days | Monthly maintenance cron (`/api/maintenance/prune`) |
| RevokedSession | Token expiry | Opportunistic prune on revoke |
| Competitor insights | Refreshed in place, bounded takes | Collector caps, no HTML stored |
| Revenue events | NEVER auto-pruned | Only removed by account deletion (with warning) |
| Audit trails (AgentActivity, OpportunityAction) | Retained with the account | Removed only by account deletion |
