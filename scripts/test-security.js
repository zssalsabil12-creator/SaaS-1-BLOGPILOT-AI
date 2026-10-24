/**
 * BlogPilot AI — security posture verification.
 *
 * Runs against a live server (default http://localhost:3000).
 * Public-surface only: no signup, no AI spend, repeatable any number of times.
 *
 * Covers: security headers, secret non-leakage in /api/health, auth gating,
 * Zod input rejection (bad slug / bad URL / oversized body / malformed JSON),
 * SSRF blocks (private IPs, metadata endpoint, javascript: scheme),
 * unsigned payment webhooks rejected, rate-limit signalling.
 *
 * Run: node scripts/test-security.js [baseUrl]
 * Exit 0 = all pass, 1 = at least one failure.
 */
const BASE = process.argv[2] || 'http://localhost:3000';

let passed = 0;
let failed = 0;
const failures = [];

function check(name, cond, detail = '') {
  if (cond) {
    passed++;
    console.log(`  PASS ${name}`);
  } else {
    failed++;
    failures.push(name);
    console.log(`  FAIL ${name} ${detail}`);
  }
}

async function req(path, { method = 'GET', body, rawBody, headers = {} } = {}) {
  const h = { ...headers };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: h,
    body: rawBody !== undefined ? rawBody : body !== undefined ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* non-JSON body */ }
  return { status: res.status, headers: res.headers, text, json };
}

console.log(`Security checks against ${BASE}`);

// 1. Security headers on the landing page.
{
  const r = await req('/');
  check('landing returns 200', r.status === 200, `got ${r.status}`);
  check('X-Frame-Options set', !!r.headers.get('x-frame-options'), 'missing');
  check('X-Content-Type-Options set', (r.headers.get('x-content-type-options') || '') === 'nosniff', 'missing');
  check('Referrer-Policy set', !!r.headers.get('referrer-policy'), 'missing');
  check('Permissions-Policy set', !!r.headers.get('permissions-policy'), 'missing');
}

// 2. Health endpoint leaks no secrets.
{
  const r = await req('/api/health');
  check('health responds (200/503)', r.status === 200 || r.status === 503, `got ${r.status}`);
  const blob = r.text;
  const leak = /(sk_live|sk_test|whsec_|AIza|xoxb|ghp_|-----BEGIN [A-Z ]*PRIVATE KEY-----)/.test(blob);
  check('health leaks no secret material', !leak, 'secret pattern found');
}

// 3. Auth gating: protected routes reject anonymous callers without oracle.
{
  const r1 = await req('/api/articles');
  check('anonymous articles list -> 401', r1.status === 401, `got ${r1.status}`);
  const r2 = await req('/api/articles/does-not-exist', { headers: { Cookie: 'auth_session=bogus' } });
  check('bogus session -> 401 (not 500)', r2.status === 401, `got ${r2.status}`);
  const r3 = await req('/api/credits');
  check('anonymous credits -> 401', r3.status === 401, `got ${r3.status}`);
}

// 4. Tool-event allowlist: unknown slugs rejected.
{
  const r = await req('/api/free-tools/event', { method: 'POST', body: { tool: 'not-a-real-tool', event: 'run' } });
  check('unknown tool slug -> 400', r.status === 400, `got ${r.status} ${r.text.slice(0, 100)}`);
}

// 5. SSRF protection on the public page-audit tool.
// NOTE: seo-page-audit allows 6 req/min per client (RATE_LIMITS.publicAnalyzer).
// This section fires 5 blocking checks (400 each), leaving budget for §6.
// A 429 here is also safe (limiter engaged before any fetch).
{
  const blocked = [
    'http://127.0.0.1/',
    'http://localhost:3000/',
    'http://169.254.169.254/latest/meta-data/',
    'http://10.0.0.1/',
    'javascript:alert(1)',
  ];
  for (const url of blocked) {
    const r = await req('/api/free-tools/seo-page-audit', { method: 'POST', body: { url } });
    check(`SSRF blocked: ${url.slice(0, 34)}`, r.status === 400 || r.status === 429, `got ${r.status}`);
  }
}

// 6. Oversized body rejected (413). Limit is 1MB (see src/lib/input-limits.ts),
// so the probe must exceed it.
{
  const r = await req('/api/free-tools/seo-page-audit', { method: 'POST', body: { url: 'https://example.com/', extra: 'x'.repeat(1_200_000) } });
  check('oversized body -> 413 (or 429 if budget spent)', [413, 429].includes(r.status), `got ${r.status}`);
}

// 7. Malformed JSON -> 400, never 500.
{
  const r = await req('/api/free-tools/event', { method: 'POST', rawBody: '{not valid json', headers: { 'Content-Type': 'application/json' } });
  check('malformed JSON -> 400', r.status === 400, `got ${r.status}`);
}

// 8. Unsigned payment webhooks are rejected and grant nothing.
{
  const s = await req('/api/stripe/webhook', { method: 'POST', body: { fake: true } });
  check('unsigned stripe webhook rejected', [400, 501].includes(s.status), `got ${s.status}`);
  const p = await req('/api/paddle/webhook', { method: 'POST', body: { fake: true } });
  check('unsigned paddle webhook rejected', [400, 501].includes(p.status), `got ${p.status}`);
  const pp = await req('/api/paypal/webhook', { method: 'POST', body: { fake: true } });
  check('unsigned paypal webhook rejected', [400, 401, 501, 503].includes(pp.status), `got ${pp.status}`);
}

// 9. Rate limiter engages with 429 + Retry-After.
// By now §5+§6 have spent the 6 req/min budget on seo-page-audit, so these
// cheap invalid-URL probes must be rejected by the limiter, not processed.
{
  let saw429 = false;
  let retryAfter = false;
  // Up to 8 probes: covers both cases (same minute window -> immediate 429;
  // fresh window rollover -> 6x400 then 429). Either way the gate must engage.
  for (let i = 0; i < 8; i++) {
    const r = await req('/api/free-tools/seo-page-audit', { method: 'POST', body: { url: 'http://127.0.0.1/' } });
    if (r.status === 429) {
      saw429 = true;
      if (r.headers.get('retry-after')) retryAfter = true;
      break;
    }
  }
  check('limiter engages (429)', saw429, 'no 429 in 8 probes');
  check('429 carries Retry-After', retryAfter, 'missing header');
}

console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
if (failures.length) console.log(`FAILURES: ${failures.join(', ')}`);
process.exit(failed ? 1 : 0);
