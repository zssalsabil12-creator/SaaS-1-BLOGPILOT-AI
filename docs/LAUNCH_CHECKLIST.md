# BlogPilot AI — Public Launch Checklist

> **Current release status (2026-12-26):** This file is the historical phase checklist, not the current production go/no-go. Use [the dated production launch gate](./PRODUCTION_LAUNCH_2026-12-26.md) for live infrastructure evidence and remaining requirements. The connected Supabase project is healthy and the production database is PostgreSQL, but Netlify production secrets, live signup/AI-worker checks, Polar sandbox webhooks, and the post-deploy public-route smoke test still need confirmation. Do not treat the historical `[x]` entries below as proof that those external production gates passed.

Evidence-backed. An item is complete only with the cited proof. Last review:
Phase 13 (see worklog).

## Infrastructure

- [x] Build green (`npm run build`, standalone output + env sync)
- [x] Cron map staggered: GSC `0 3 * * *`, Autopilot `0 4 * * *`, prune `0 5 1 * *` (`vercel.json`)
- [x] Cron auth: `CRON_SECRET` bearer on all three; 500 when unconfigured (fail closed)
- [x] Function timeout 60s; GSC sync caps 5 sites/run, oldest-first rotation (partial runs expected, never fatal)
- [x] Single region `sfo1` — ACCEPTED LIMITATION (latency outside US-West, no failover)
- [x] Security headers: CSP, `X-Frame-Options: DENY` + `frame-ancestors 'none'`, HSTS preload, nosniff (`next.config.ts` + `vercel.json`)
- [x] Rate limits production-safe: Redis driver when configured, memory otherwise; explicit fail modes (AI spend fails closed, everything else fails open — `src/lib/rate-limit.ts`); dedicated agency bucket (30/min) after E2E proved 10/min false-positives real setup flows
- [x] Data retention: `docs/DATA_RETENTION.md` (cascade/retain table); ToolEvent 90d prune cron; GSC 120d prune in sync; revenue never auto-pruned

## Security

- [x] Secrets: no `NEXT_PUBLIC_*` secrets; server-only imports never in client components (audited Phase 12)
- [x] Secrets at rest encrypted (AES-256-GCM, `src/lib/encryption.ts`); masked in responses (`maskSecret`, `hasApiKey`)
- [x] No secrets in logs (audited); error payloads sanitized via `apiError` (~35 routes)
- [x] Tenant isolation: test suite incl. IDOR/RBAC/entitlement/security/browser files, all green
- [x] OAuth: HMAC state + nonce + 10-min expiry + cookie match + single-use codes; tokens encrypted
- [x] SSRF: `validateFetchUrl` on every user-URL fetch incl. redirect hops
- [x] Abuse: auth buckets on checkout/capture/callback/me; `publicAnalyzer` + `freeAiDaily` on AI tools (heuristic degrade, never fail); tool-event endpoint hardened to `getClientIp`
- [x] Live browser QA: Playwright + headless Chromium (`e2e/`, 8 specs) — public funnel, auth/activation, agency two-context flow, responsive 375/768/1440, keyboard, axe serious/critical clean
- [x] Edge proxy accepts valid Bearer sessions on API routes (fixed: previously 401'd before routes ran; verified by E2E)
- [x] Deep-link tab switching works for in-app query navigation (fixed: session-restore reset + missing search-param subscription; regression-tested)
- [x] API exposure audit automated (`tests/api-exposure.test.ts`): every route authed/signed or explicitly public-by-design

## Billing

- [x] Webhooks: Stripe/Paddle/PayPal/Payeer/Airtm signature-verified, `ProcessedEvent` idempotent, release-on-failure retryable
- [x] Duplicate delivery → no-op with 200 (tested pattern: `activatePlan` same-transaction claim)
- [x] Refunds: Stripe/Paddle claw back (fixed 10, clamped); PayPal REFUNDED/REVERSED records pending review + clawback (no auto-cancel); Payeer/AirTM have NO refund webhook — DOCUMENTED GAP, manual reconciliation via RefundReview rows
- [x] Refund idempotency: one row per provider event (`RefundReview.externalId` unique), duplicates collapse, resolve-once (409 after), balances never negative (tested)
- [x] Entitlements enforced server-side (`src/lib/entitlements.ts`): sites, autopilot L2/L3, publish, auto-publish, invites, agency, reports
- [x] Failed/expired/cancelled subscriptions suspend paid capabilities, preserve data (tested)

## Authentication

- [x] Signup (409 dupe, 402 n/a, rate-limited), login (401 matrix, rate-limited), logout (revocation), Google OAuth (verified flow + funnel attribution)
- [x] Sessions: HMAC, 30-day expiry, revocation list (60s verification cache — documented tradeoff)
- [x] Self-serve account deletion live (`DELETE /api/account` + Billing danger zone): email + password re-auth, explicit retention statement, subscription suspended locally, provider billing requires manual cancel (stated). Financial rows go with the account (warned); anonymous analytics + webhook idempotency preserved. Tested: self-delete cascade, no cross-account delete, OAuth-only flow, member leave preserves workspace. See `docs/DATA_RETENTION.md`.

## SEO

- [x] robots: allow `/`, disallow `/api/`, `/dashboard`; sitemap: home, free-tools hub, signup, 39 tools, 3 guides, 3 comparisons — no private/auth/parameterized URLs
- [x] Canonicals on tools + comparisons; unique titles/descriptions (registry-tested); FAQPage JSON-LD where content qualifies; BreadcrumbList; WebPage on comparisons
- [x] No hreflang (UI is English; generation supports 9 languages — no misleading locale claims)
- [x] Noindex: auth pages not in sitemap (signup intentionally indexed for conversion)
- [x] Comparison pages: 3 pages, shared quality-gate template (positioning + fair strengths + OUR limitations + verdict + FAQ), no fabricated competitor claims

## Free Tools / Conversion

- [x] 7 high-intent tools wired with tracking + result CTAs + related tools (audit, opportunity, gap, links, entities, density, meta)
- [x] Anonymous funnel: view → run → result → CTA → signup (ref journey, no PII)
- [x] Signup `?from=tool-x` banner + seed handoff + Command Center first-value moment (email + OAuth paths)
- [x] Trending strip from real 7-day runs (falls back to editor's picks, never fake ranks)
- [x] Experiments: deterministic `getVariant` helper on hub hero CTA only; no stats engine, no significance claims

## AI / Providers

- [x] Free AI tools degrade to heuristics when the daily budget is spent (never 429-without-value)
- [x] Generation: atomic credit decrement, refund-on-failure, AiUsage ledger
- [x] Autopilot AI wording rides unmetered paths by design; run budgets bound blast radius (documented Phase 9)

## Publishing / Affiliate / Autopilot

- [x] Publish: ownership + entitlement + quality gate + idempotent replay; autopilot NEVER auto-publishes (Phase 9)
- [x] Affiliate: disclosure blocks, `rel="sponsored"`, SSRF-validated destinations, density/relevance/country gates
- [x] Autopilot availability by plan: L0/L1 all plans (incl. lapsed); L2/L3 active subscription any paid tier. Unchanged in Phase 12 (deliberate, non-breaking). Landing states autopilot included on every plan.

## Reporting / Agency

- [x] Client reports deterministic + trust-labeled + secret-scanned (tested); generation audit-logged
- [x] RBAC + invitations + white-label brand validated server-side (tested incl. escalation/replay/expiry)

## Error handling / Observability

- [x] Actionable honest errors; no stacks to clients; cron failures visible (GSC status fields, run-finished rows, prune payload)
- [x] Structured server logging convention (`src/lib/observability.ts`): single-line JSON with route/operation/ids, secret-shaped keys redacted (tested). No external platform — Vercel logs + DB status fields remain the collector; see `docs/OPERATIONS.md` for alert patterns
- [x] Public health endpoint (`GET /api/health`): database/env/cron/AI checks, 200/503, no secrets (tested)
- [x] GSC cron reports explicit `complete`/`partial` status with skipped-site counts (never claims full syncs)

## Activation / Retention

- [x] Definition: site + real opportunity + real action (`activated` in activation API; page views never count)
- [x] Churn/retention signals in activation API (inactivity, ignored queue, autopilot failures, integration errors, expiring subscription)
- [x] Onboarding checklist + first-value seed banner live on Command Center

## Public Launch Surface — Phase 14

Implementation completed for the public release surface:

- [x] Header navigation consolidated: Platform / Free Tools / Pricing, with Methodology, Comparisons, FAQ, Security, Resources, and About grouped under Resources.
- [x] Responsive mobile Resources section added to the global navigation.
- [x] Human-readable public site map added at /site-map with product, resource, legal, tool-category, tool, and comparison links.
- [x] Acceptable Use Policy added at /acceptable-use.
- [x] Refund & Cancellation Policy added at /refunds.
- [x] Legal navigation unified across Privacy, Terms, Cookies, Security, Acceptable Use, and Refunds.
- [x] Public sitemap extended for the new launch-critical pages.
- [x] Footer extended with Acceptable Use, Refunds & Cancellation, and Site Map.
- [x] Methodology page expanded with an observable-signal pipeline and diagnostic scorecard.
- [x] ESLint configuration excludes generated deployment/** output from source linting.
- [x] React render-purity fixes applied to the freshness badge and sidebar skeleton.

Verification note superseded by Phase 15 below: the latest post-edit typecheck, full source lint, production build, and public smoke tests were executed successfully on October 6, 2026.

## SEO / GEO Hardening — Phase 15 — October 6, 2026

- [x] Added /guides plus five evergreen, source-backed SEO/GEO guides.
- [x] Added per-guide canonical metadata, Open Graph/Twitter metadata, Article/WebPage/BreadcrumbList structured data, tool CTAs, and primary-source links.
- [x] Connected Guides from the global Resources menu, footer, Resources hub, and human-readable Site Map.
- [x] Added all guide URLs to the XML sitemap.
- [x] Added explicit public crawler rules for Googlebot, Bingbot, OAI-SearchBot, and PerplexityBot while keeping private application/API surfaces blocked.
- [x] Added optional /llms.txt as a machine-oriented public context index. This is supplementary and not a Google ranking requirement.
- [x] Strengthened Organization/WebSite structured data and semantic topic coverage.
- [x] Added optional Google/Bing webmaster verification metadata from environment variables.
- [x] Removed/softened misleading demo/live-status and ranking/security marketing language.
- [x] Updated comparison wording where an external product claim had become outdated.

### Fresh verification — October 6, 2026

- [x] npm run typecheck — exit code 0.
- [x] Full eslint src --quiet — exit code 0.
- [x] Final npm run build — exit code 0; 240/240 static pages generated; standalone output copied successfully.
- [x] Production black-box smoke test — 23/23 launch-critical public routes returned HTTP 200 with 0 runtime errors and 0 unexpected redirects.
- [x] /robots.txt — HTTP 200; OAI-SearchBot and PerplexityBot rules present.
- [x] /sitemap.xml — HTTP 200; guide URLs present.
- [x] /llms.txt — HTTP 200; canonical guide/tool/methodology links present.

### Launch interpretation

The controllable technical SEO/GEO surface is hardened: crawl access, internal discovery, canonical URLs, structured data, source-backed educational content, public tool clusters, and AI-crawler access are covered. This does not guarantee rankings, AI citations, traffic, or revenue; those outcomes depend on indexing, content quality, competition, external authority, demand, and observed search/AI performance.

### Remaining production configuration gates

- [ ] Provision production PostgreSQL and switch DATABASE_URL from local SQLite.
- [ ] Configure real Upstash Redis credentials for shared cache/rate limits in multi-instance production.
- [ ] Configure real Google OAuth / Search Console credentials and verify the production domain/property.
- [ ] Configure production payment/provider/webhook secrets and production site URL values.
- [ ] After deployment, submit sitemap.xml in Google Search Console and Bing Webmaster Tools and inspect representative URLs.

### Non-blocking warning

Next.js reports a production configuration warning for the custom immutable Cache-Control rule on /_next/static/(.*). It does not fail build or runtime verification.

