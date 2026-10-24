/**
 * BlogPilot AI — live readiness smoke test.
 *
 * Runs against a live server (default http://localhost:3000).
 * Public-surface only: no signup, no AI spend, repeatable any number of times.
 * Answers one question: "is this deployment up and sane?"
 *
 * For adversarial checks (XSS/SSRF/oversized/webhooks/rate limits) see
 * scripts/test-security.js. For the full authenticated journey
 * (signup -> credits -> articles -> billing) see scripts/e2e-test.mjs.
 *
 * Run: node scripts/smoke-test.js [baseUrl]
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

async function req(path, { method = 'GET', body, headers = {} } = {}) {
  const h = { ...headers };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: h,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* non-JSON body */ }
  return { status: res.status, headers: res.headers, text, json };
}

console.log(`Smoke test against ${BASE}`);

// 1. Core pages.
{
  const landing = await req('/');
  check('landing 200 + HTML', landing.status === 200 && landing.text.includes('<html'), `got ${landing.status}`);
  const robots = await req('/robots.txt');
  check('robots.txt 200', robots.status === 200, `got ${robots.status}`);
  const sitemap = await req('/sitemap.xml');
  check('sitemap.xml 200 + URLs', sitemap.status === 200 && sitemap.text.includes('<url'), `got ${sitemap.status}`);
}

// 2. Health: database reachable; degraded only for missing optional config.
{
  const r = await req('/api/health');
  check('health responds', r.status === 200 || r.status === 503, `got ${r.status}`);
  check('health: database reachable', r.json?.data?.checks?.database?.ok === true, r.text.slice(0, 120));
}

// 3. Protected API surface rejects anonymous callers (no stack traces).
{
  for (const p of ['/api/articles', '/api/credits', '/api/sites', '/api/opportunities']) {
    const r = await req(p);
    const clean = r.status === 401 && !r.text.includes('at ') && !r.text.includes('node_modules');
    check(`anonymous ${p} -> clean 401`, clean, `got ${r.status}`);
  }
}

// 4. Public free-tools surface is alive.
{
  const r = await req('/api/free-tools/trending');
  check('free-tools trending responds', [200, 429].includes(r.status), `got ${r.status}`);
}

// 5. Payment webhooks fail closed without signatures (never 500, never grant).
{
  const s = await req('/api/stripe/webhook', { method: 'POST', body: { fake: true } });
  check('stripe webhook fail-closed', [400, 501].includes(s.status), `got ${s.status}`);
  const p = await req('/api/paddle/webhook', { method: 'POST', body: { fake: true } });
  check('paddle webhook fail-closed', [400, 501].includes(p.status), `got ${p.status}`);
}

console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
if (failures.length) console.log(`FAILURES: ${failures.join(', ')}`);
process.exit(failed ? 1 : 0);
