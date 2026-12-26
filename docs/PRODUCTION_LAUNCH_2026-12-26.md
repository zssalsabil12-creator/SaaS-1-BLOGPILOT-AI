# BlogPilot AI — production launch gate

**Review date:** 2026-12-26  
**Decision:** **Infrastructure and account flows are healthy; paid public launch remains NO-GO until AI generation and Polar Sandbox billing are verified end to end.**  
**Published production:** `d129a42e4f198e0e4750ad36e05610a900f3ec14` on `https://blogpilotai.netlify.app`.  
**Scope:** connected GitHub repository, live Netlify site, and connected Supabase project. No secret values are recorded here.

## Verified in this review

### Database and security

- Supabase project `SaaS 1` is `ACTIVE_HEALTHY` in `eu-west-1` on PostgreSQL 17.12.
- Security, performance, and health advisor checks completed with no warning-or-higher findings after remediation.
- The production `User`, `Subscription`, and `AiGenerationJob` tables are present.
- `AiGenerationJob` has RLS enabled with a server-role policy. The six trusted Netlify runtime roles have SELECT/INSERT/UPDATE/DELETE; `anon` and `authenticated` do not.
- A final privilege audit returned **zero** table-level SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, or MAINTAIN privileges for either public API role across public application tables.
- The security hotfix was already applied directly to the production database. Its exact migration SHA-256 was then recorded as applied in `_prisma_migrations` using Prisma's manual-hotfix reconciliation pattern. The production history now contains nine applied migrations; no failed migration row remains.

### Live application checks

- `GET /api/health` returned HTTP 200 with `status: ready`. Database provider, connection, application schema, generation queue, worker authentication secret, session signing, AES-256-GCM encryption, and AI provider configuration all passed.
- Live routes returned HTTP 200: `/`, `/pricing`, `/refund-policy`, `/signup`, `/free-tools`, `/robots.txt`, and `/sitemap.xml`.
- `robots.txt` includes the sitemap and an OAI-SearchBot directive. The sitemap contained 85 URLs.
- A temporary production account completed signup, authenticated session read, logout, login, account deletion, and post-deletion session rejection. The test account was deleted; no test account was left behind.
- The unsigned Polar webhook probe returned 403 (the endpoint requires a valid signature); an unauthenticated Polar checkout request returned 401. These are expected security responses, not payment success tests.

### Deployment configuration

- Netlify is connected to `zssalsabil12-creator/SaaS-1-BLOGPILOT-AI` and deploys the `main` branch.
- Production environment metadata includes `DATABASE_URL`, `AUTH_SECRET`, `ENCRYPTION_KEY`, `APP_URL`, `CRON_SECRET`, Polar access/webhook settings, and the three Polar product-ID variable names. Runtime health confirms the database, auth, encryption, worker secret, and AI provider values are valid.
- `APP_URL` is `https://blogpilotai.netlify.app`. The public `NEXT_PUBLIC_SITE_URL` is now set in the Production context in `netlify.toml`; the new production build must publish before its runtime effect is considered verified.
- A Deploy Preview confirmed the TOML file parses and the preview build completes. Its HTTP routes are protected by Netlify's preview password, as expected.

## Release changes already merged

- PR #25 added the article-generation queue and worker-secret health gates, the queue readiness integration check, regression fixtures, an idempotent PostgreSQL security migration, and this launch report.
- PR #26 added the Production-only canonical origin. Its first Production deploy failed with a non-zero build exit after a database migration command was added to the Netlify build. The migration SQL itself was already applied and verified in Supabase; the Prisma history row was reconciled separately. No new Production version was published by that failed deploy; the previous ready deploy remained live.
- The current release candidate removes database migration execution from the Netlify build so a transient database/build-network issue cannot prevent a code deploy. The Prisma migration file remains version-controlled and is recorded as applied in production. Future schema changes must use a dedicated, reviewed database migration/reconciliation step before the app deploy rather than running migrations inside every Netlify build.

## Remaining gates before paid launch

1. **Publish the current Netlify configuration fix.** Confirm the next Production deploy reaches `ready`, then verify `/api/health` remains ready and canonical metadata/sitemap use `https://blogpilotai.netlify.app`.
2. **AI article generation end to end.** With explicit approval for a small provider API spend, create a test account, submit one short article, confirm the background function completes the job, verify one credit is charged, then test a controlled failure/refund and clean up the test account. This test has not yet been run because it may incur AI-provider charges.
3. **Polar Sandbox billing.** Confirm `POLAR_ENV` is `sandbox` with Sandbox credentials and the three Sandbox plan products. Then test checkout, signed webhook delivery, duplicate-event idempotency, subscription activation/renewal/cancellation, credit allocation, and the customer portal. Do not test checkout with live Production credentials or create a real charge. The current Production configuration has the Polar credential and product variable names, but a Sandbox checkout has not been completed.
4. **Operational provider checks.** Verify Google OAuth callbacks, SERPER, PageSpeed quota behavior, and IndexNow submission with real provider responses. These are secondary to account safety and payments; the PageSpeed keyless fallback is rate-limited.
5. **Post-launch observability.** Review Netlify function logs and Supabase advisors after the first real users. Keep the runtime database credential least-privileged; do not use a project-owner credential if a dedicated runtime role is available.

## Launch rule

Do not advertise paid plans as live or direct customers to production checkout until the remaining AI and Polar Sandbox gates have recorded passes. A healthy database, successful signup, green CI, and a ready deployment do not by themselves prove that paid generation, billing, renewals, and refunds work end to end.
