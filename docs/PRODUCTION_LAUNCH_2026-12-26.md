# BlogPilot AI — production launch gate

**Review date:** 2026-12-26  
**Decision:** **NO-GO for paid public launch until the external production gates below pass.**  
**Scope:** repository, connected Supabase project, and application/database launch configuration. This report deliberately separates verified infrastructure facts from settings and end-to-end behavior that could not be inspected from the available deployment connection.

## Verified in this review

- The connected Supabase project `SaaS 1` is `ACTIVE_HEALTHY` in `eu-west-1` on PostgreSQL 17.12.
- Supabase security, performance, and health advisor categories completed with no warning-or-higher findings. The informational linter did identify `AiGenerationJob` as RLS-enabled without a policy.
- The production database contains the application `User`, `Subscription`, and `AiGenerationJob` tables and eight completed Prisma migrations through `20261222153000_ai_spend_budgets`.
- The public Supabase roles `anon` and `authenticated` did not have CRUD access to application tables. They did have unnecessary table maintenance privileges; these were revoked. A follow-up query confirmed zero public-table CRUD/TRUNCATE privilege risks.
- `AiGenerationJob` had RLS enabled but no policy, and the Netlify runtime role did not have table privileges. A focused server-role policy and grants were applied in Supabase; follow-up privilege checks confirmed that the runtime role has SELECT/INSERT/UPDATE/DELETE while public roles have no SELECT or INSERT on the queue table.
- The repository now carries an idempotent Prisma migration for that production remediation. It is deliberately idempotent so the already-applied hotfix can safely be reconciled by the normal migration process.
- The latest `main` CI run before this release branch passed lint, typecheck, tests, and production build. The additional release-branch changes still require their own CI run before merge.

## Code changes in this release candidate

- `GET /api/health` now performs a harmless read against the article-generation queue and fails readiness if the application runtime cannot access it.
- The Integrations readiness mapper labels queue-permission failures explicitly.
- Regression fixtures cover successful readiness and a missing queue permission.
- A versioned Prisma migration records the Supabase privilege/RLS hardening for repeatable future deployment.

## Required before paid launch

These checks require Netlify/Polar provider access or a live browser/payment flow and were **not** verifiable from the current connected tools:

1. **Netlify production configuration:** verify that `DATABASE_URL`, `AUTH_SECRET` (at least 32 characters), `ENCRYPTION_KEY` (Base64 decoding to exactly 32 bytes), `APP_URL`, `NEXT_PUBLIC_SITE_URL`, and `CRON_SECRET` are set in the Production context with the correct build/function scopes. `APP_URL` and `NEXT_PUBLIC_SITE_URL` must be the same canonical HTTPS origin. Do not paste secret values into chat or commit them.
2. **Schema reconciliation:** deploy the current main/release code and run `npm run db:migrate:deploy` against the production Supabase URL. This records the idempotent hardening migration in Prisma migration history. Confirm `/api/health` reports `ready` and `articleGenerationQueue.ok=true`.
3. **Signup/login:** in a private browser, create a new test account, sign out, sign back in, and verify account persistence after a fresh browser session. Confirm the account is not duplicated and no secrets appear in responses/logs.
4. **AI queue:** submit a small test article, verify the Netlify background function receives the job and marks it completed, then force a controlled failure and verify the one-credit refund occurs exactly once. Confirm a successful job creates the expected usage record.
5. **Polar sandbox:** verify production product IDs are mapped to the three plans, then use Polar sandbox credentials and products for a non-live checkout rehearsal. Verify signed webhook delivery, idempotent duplicate delivery, subscription activation/renewal/cancellation, credit allocation, and the customer portal. Never use a live charge as a test.
6. **SEO/domain smoke test:** confirm the homepage, pricing, refund policy, robots, sitemap, and free-tool routes return expected HTTP status on the canonical domain; confirm canonical URLs all use that host and submit the sitemap in Search Console/Bing Webmaster Tools once domain ownership is verified.
7. **Optional provider paths:** Google OAuth/Search Console, SERPER, PageSpeed, and IndexNow should be marked ready only after real provider responses, not merely because environment values are present. PageSpeed keyless fallback may rate-limit and is not a launch blocker if the UI clearly reports this.
8. **Security final pass:** review Netlify function logs for runtime errors, inspect current Supabase advisors again, and confirm the application database URL uses the least-privileged server role rather than a project-owner credential.

## Launch rule

Do not advertise paid plans as live and do not direct customers to production checkout until every required item above has a recorded pass. A green build or a healthy database host alone is not proof that registration, AI generation, billing, and refunds work end to end.
