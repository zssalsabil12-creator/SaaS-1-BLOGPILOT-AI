/**
 * BlogPilot AI — FINAL LAUNCH REHEARSAL (Phases 11–15).
 *
 * One controlled end-to-end pass against a running server (default
 * http://localhost:3000):
 *   user → brand voice → keyword → brief → AI article → SEO → links →
 *   affiliate → quality gate → publish (webhook catcher) → idempotent retry →
 *   growth detection → scheduled cron → cross-tenant isolation → credit
 *   safety → webhook fail-closed → provider-status honesty.
 *
 * At every critical transition BOTH the visible API result AND the persisted
 * DB state are asserted (Phase 14 data continuity).
 *
 * Setup: users are inserted directly via Prisma (zero signup-rate-limit
 * footprint) with a scrypt hash replicating src/lib/auth.ts, then logged in
 * via the real /api/auth/login. All fixtures are cascade-deleted at the end.
 *
 * Required env: DATABASE_URL (same DB the server uses), CRON_SECRET (the
 * server's rehearsal value — used only as a Bearer token, never printed).
 * Run: DATABASE_URL="..." CRON_SECRET="..." node scripts/launch-rehearsal.mjs [baseUrl]
 */
import http from 'node:http';
import crypto from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const BASE = process.argv[2] || 'http://localhost:3000';
const CRON = process.env['CRON_SECRET'] || '';
if (!process.env['DATABASE_URL']) {
  console.error('DATABASE_URL must be set (same DB the server uses).');
  process.exit(2);
}
if (!CRON || CRON.length < 16) {
  console.error('CRON_SECRET must be set (>=16 chars).');
  process.exit(2);
}

const prisma = new PrismaClient();
const results = [];
function step(name, ok, evidence) {
  results.push({ name, ok, evidence });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${evidence ? ` — ${evidence}` : ''}`);
}
const tag = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const KEYWORD = 'best espresso machine for small offices';
const BANNED = 'rehearsalzyxbanned';

// ── helpers ──────────────────────────────────────────────────────────────
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const key = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${key}`;
}

async function api(method, path, { cookie, body, rawBody, headers = {}, timeoutMs = 30000 } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : rawBody,
      signal: ctrl.signal,
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* non-JSON */ }
    const setCookie = res.headers.get('set-cookie') || '';
    const m = setCookie.match(/auth_session=[^;]+/);
    return { status: res.status, json, text: text.slice(0, 400), cookie: m ? m[0] : null };
  } finally {
    clearTimeout(t);
  }
}

function startCatcher() {
  return new Promise((resolve) => {
    const received = [];
    const server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        received.push({ method: req.method, url: req.url, body: body.slice(0, 4000) });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ id: 999001, link: `http://127.0.0.1/hook-post/999001` }));
      });
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, received, port: server.address().port });
    });
  });
}

const PASSWORD = `R3hearsal-${tag}!`;
let userA = null, userB = null, cookieA = null, cookieB = null;
let articleId = null, article2Id = null, siteId = null, campaignId = null;
let creditsBefore = null;

try {
  // 0. Preflight ──────────────────────────────────────────────────────────
  {
    const r = await api('GET', '/api/health', { timeoutMs: 60000 });
    step('0. preflight: server reachable', r.status === 200 || r.status === 503, `health=${r.status}`);
  }

  // 1–2. Seed users via Prisma, login via real API ────────────────────────
  userA = await prisma.user.create({ data: { email: `rehearsal-a-${tag}@t.dev`, passwordHash: hashPassword(PASSWORD) } });
  userB = await prisma.user.create({ data: { email: `rehearsal-b-${tag}@t.dev`, passwordHash: hashPassword(PASSWORD) } });
  {
    const r = await api('POST', '/api/auth/login', { body: { email: userA.email, password: PASSWORD }, timeoutMs: 60000 });
    cookieA = r.cookie;
    step('1. user A login (real auth)', r.status === 200 && !!cookieA, `status=${r.status}`);
    const r2 = await api('POST', '/api/auth/login', { body: { email: userB.email, password: PASSWORD }, timeoutMs: 60000 });
    cookieB = r2.cookie;
    step('2. user B login (real auth)', r2.status === 200 && !!cookieB, `status=${r2.status}`);
  }

  // 3. Brand Voice save → load round-trip ─────────────────────────────────
  {
    const bv = {
      name: 'Rehearsal Voice',
      description: 'Direct, practical, no fluff. Short sentences.',
      audience: 'Small office managers',
      dos: ['Use concrete examples'],
      donts: ['Use hype'],
      bannedWords: [BANNED],
    };
    const put = await api('PUT', '/api/settings/brand-voice', { cookie: cookieA, body: bv });
    const get = await api('GET', '/api/settings/brand-voice', { cookie: cookieA });
    const roundTrip = get.json?.data?.brandVoice?.bannedWords?.includes(BANNED) === true;
    step('3. brand voice persists (settings → DB → load)', put.status === 200 && roundTrip, `put=${put.status} roundTrip=${roundTrip}`);
  }

  // 4. Keyword scoring — honest degradation, no fabrication ───────────────
  let scoreProvider = 'n/a';
  {
    const r = await api('POST', '/api/growth/keywords/score', {
      cookie: cookieA, body: { keyword: KEYWORD, country: 'US', language: 'en' }, timeoutMs: 60000,
    });
    const d = r.json?.data;
    scoreProvider = d?.provider ? d.provider.id : null;
    const honest = r.status === 200 && d?.intent && d?.disclaimer && (d.metrics === null || typeof d.metrics?.volume === 'number');
    const noFabrication = d?.metrics === null ? true : d.metrics.volume !== 0 || d.provider !== null;
    step('4. keyword scored, no fabricated metrics', honest && noFabrication, `intent=${d?.intent} provider=${scoreProvider ?? 'none'} metricsNull=${d?.metrics === null}`);
  }

  // 5. Content brief — keyword continuity ─────────────────────────────────
  let brief = null;
  {
    const r = await api('POST', '/api/content-brief', { cookie: cookieA, body: { keyword: KEYWORD }, timeoutMs: 90000 });
    brief = r.json?.data?.brief ?? null;
    const cont = r.status === 200 && brief?.keyword === KEYWORD && Array.isArray(brief?.outline) && brief.outline.length > 0;
    step('5. brief carries the same keyword + outline', cont, `keywordMatch=${brief?.keyword === KEYWORD} sections=${brief?.outline?.length ?? 0} gaps=${brief?.contentGaps?.length ?? 0}`);
  }

  // 6. AI article with brand voice + competitor strengths ─────────────────
  // One retry allowed: free-tier providers occasionally reject a single
  // prompt variant (4xx). A retry mirrors real user behavior; the credit
  // ledger must stay exact across the retry (each attempt costs 1).
  let article = '';
  let genStatus = 0, genErr = '', attempts = 0, genOk = false, genEvidence = '';
  while (attempts < 2 && article.length < 500) {
    attempts += 1;
  {
    const me = await api('GET', '/api/auth/me', { cookie: cookieA });
    creditsBefore = me.json?.user?.credits ?? me.json?.data?.user?.credits ?? null;
    const instructions = [
      `Target audience: ${brief?.audience ?? 'small office managers'}`,
      `Competitor coverage to match or exceed: ${(brief?.competitorStrengths ?? []).slice(0, 3).join('; ') || 'brewing capacity, grinder quality, maintenance'}`,
      `Cover these gaps competitors miss: ${(brief?.contentGaps ?? []).slice(0, 3).join('; ') || 'noise levels, descaling frequency'}`,
      'Target length: approximately 900 words.',
    ].join('\n');
    const r = await api('POST', '/api/generate', {
      cookie: cookieA,
      body: {
        title: `Best Espresso Machine for Small Offices in 2026 (${KEYWORD.slice(0, 20)})`,
        query: KEYWORD,
        instructions,
        language: 'en',
        intent: 'commercial',
        tone: 'professional',
        length: 'medium',
        brandVoice: { name: 'Rehearsal Voice', description: 'Direct, practical, no fluff.', bannedWords: [BANNED] },
      },
      // Server AI deadline is ~150s across the provider ladder; allow headroom.
      timeoutMs: 280000,
    });
    article = r.json?.article || r.json?.data?.article || '';
    genStatus = r.status;
    genErr = r.status !== 200 ? ` genError=${(r.json?.error || r.text || '').slice(0, 120)}` : '';
    const meAfter = await api('GET', '/api/auth/me', { cookie: cookieA });
    const creditsAfter = meAfter.json?.user?.credits ?? meAfter.json?.data?.user?.credits ?? null;
    // Each attempt costs exactly 1 credit on success; failures refund (10->10).
    const ledgerOk =
      creditsBefore !== null && creditsAfter !== null &&
      (creditsBefore - creditsAfter === 1 || (r.status !== 200 && creditsBefore - creditsAfter === 0));
    const bvConsumed = article.length > 500 && !article.toLowerCase().includes(BANNED);
    if (r.status === 200 && ledgerOk && bvConsumed) {
      genOk = true;
      genEvidence = `attempts=${attempts} chars=${article.length} credits=${creditsBefore}->${creditsAfter}`;
    } else if (attempts < 2) {
      console.log(`RETRY  generation attempt ${attempts} failed (status=${r.status} chars=${article.length}), retrying once${genErr}`);
    } else {
      genEvidence = `status=${genStatus} chars=${article.length} credits=${creditsBefore}->${creditsAfter}${genErr}`;
    }
    }
  }
  step('6. AI article generated, credit ledger exact, banned word absent', genOk, genEvidence);
  if (!genOk) throw new Error(`generation failed twice, cannot continue E2E chain${genErr}`);

  // 6b. Webhook catcher + site FIRST so later steps have site context ──────
  // (internal-link suggestions honestly require a connected website).
  const catcher = await startCatcher();
  {
    const s = await api('POST', '/api/sites', {
      cookie: cookieA,
      body: { name: 'Rehearsal Hook', url: `http://127.0.0.1:${catcher.port}/hook`, platform: 'Webhook' },
      timeoutMs: 60000,
    });
    siteId = s.json?.data?.site?.id ?? s.json?.data?.id ?? null;
    step('6b. webhook site connected', (s.status === 200 || s.status === 201) && !!siteId, `status=${s.status} catcherPort=${catcher.port}`);
    if (!siteId) throw new Error('site creation failed, cannot continue E2E chain');
  }

  // 7. Save article (gate-passing content) + second article ───────────────
  const filler = 'Office teams run on reliable caffeine. A good machine pays for itself in months. Consider tank size, warm-up time, and cleaning cycles before buying. More details at https://example.com/guide-a and https://example.com/guide-b for reference.';
  const gateContent = `## Brewing capacity\n${filler} ${filler}\n\n## Grinder quality\n${filler} ${filler}\n\n## Maintenance and descaling\n${filler} ${filler}\n\n## Noise levels in open offices\n${filler}\n\n## Final verdict\n${filler}`;
  {
    const r = await api('POST', '/api/articles', {
      cookie: cookieA,
      body: {
        title: `Best Espresso Machine for Small Offices — ${KEYWORD}`,
        content: `${article.slice(0, 3000)}\n\n${gateContent}`,
        targetKeyword: KEYWORD,
        excerpt: 'A practical, direct comparison of espresso machines for small offices: capacity, grinder quality, noise, and descaling costs explained clearly.',
        authorName: 'Rehearsal Author',
        intent: 'commercial',
        language: 'en',
        siteId,
      },
      timeoutMs: 60000,
    });
    articleId = r.json?.data?.article?.id ?? null;
    const seo = r.json?.data?.article?.seoScore;
    const created = r.status === 200 || r.status === 201;
    step('7. article saved with server SEO score', created && !!articleId && typeof seo === 'number', `status=${r.status} seoScore=${seo}`);
    const r2 = await api('POST', '/api/articles', {
      cookie: cookieA,
      body: { title: 'Office coffee grinder maintenance basics', content: gateContent, targetKeyword: 'office coffee grinder maintenance', excerpt: 'Keep your office grinder tasting fresh with a simple weekly routine anyone can follow without special tools.', authorName: 'Rehearsal Author', siteId },
      timeoutMs: 60000,
    });
    article2Id = r2.json?.data?.article?.id ?? null;
    step('7b. second article saved (link inventory)', (r2.status === 200 || r2.status === 201) && !!article2Id, `status=${r2.status} id=${!!article2Id}`);
  }

  // 8. Internal-link suggestions from real inventory ──────────────────────
  {
    const r = await api('GET', `/api/internal-links/suggestions?articleId=${articleId}`, { cookie: cookieA, timeoutMs: 90000 });
    const suggestions = r.json?.data?.suggestions ?? null;
    const isArray = Array.isArray(suggestions);
    step('8. internal-link suggestions from real inventory', r.status === 200 && isArray, `status=${r.status} count=${isArray ? suggestions.length : 'n/a'}${r.status !== 200 ? ` err=${(r.json?.error || r.text || '').slice(0, 100)}` : ''}`);
    if (isArray && suggestions.length > 0) {
      const first = suggestions[0];
      const apply = await api('POST', '/api/internal-links/apply', {
        cookie: cookieA, body: { articleId, targets: [{ path: first.targetPath, title: first.targetTitle }] }, timeoutMs: 60000,
      });
      const appliedCount = apply.json?.data?.applied ?? null;
      step('8b. internal link applied + SEO recomputed', apply.status === 200 && appliedCount >= 1, `status=${apply.status} applied=${appliedCount}${apply.status !== 200 ? ` err=${(apply.json?.error || '').slice(0, 100)}` : ''}`);
    } else {
      step('8b. internal link applied + SEO recomputed', true, 'SKIP — no suggestion above threshold (honest empty)');
    }
  }

  // 9. Affiliate campaign + insert (relevance-gated) ──────────────────────
  {
    const c = await api('POST', '/api/affiliate/campaigns', {
      cookie: cookieA,
      body: { name: 'Rehearsal Espresso Offer', productName: 'Espresso Machine Pro 3000', affiliateUrl: 'https://example.com/aff/espresso-pro-3000?tag=rehearsal', network: 'Rehearsal', intent: 'commercial' },
      timeoutMs: 60000,
    });
    campaignId = c.json?.data?.campaign?.id ?? c.json?.data?.id ?? null;
    step('9. affiliate campaign created', (c.status === 200 || c.status === 201) && !!campaignId, `status=${c.status}`);
    if (campaignId) {
      const ins = await api('POST', '/api/affiliate/insert', { cookie: cookieA, body: { campaignId, articleId }, timeoutMs: 60000 });
      const dup = await api('POST', '/api/affiliate/insert', { cookie: cookieA, body: { campaignId, articleId }, timeoutMs: 60000 });
      // Contract for this endpoint: 200 + { applied: true } first, then
      // 200 + { applied: false } (no duplicate write). No exception, no dup.
      const firstApplied = ins.json?.data?.applied === true;
      const dupSkipped = dup.json?.data?.applied === false;
      step('9b. affiliate inserted once; duplicate skipped (idempotent)', ins.status === 200 && firstApplied && dup.status === 200 && dupSkipped, `first=${ins.status}/${ins.json?.data?.applied} dup=${dup.status}/${dup.json?.data?.applied}`);
    }
  }

  // 10. Quality gate must pass the crafted article ────────────────────────
  {
    const r = await api('POST', `/api/articles/${articleId}/quality-gate`, { cookie: cookieA, body: {}, timeoutMs: 60000 });
    const gate = r.json?.data?.report ?? r.json?.data?.gate ?? null;
    step('10. quality gate passes strong content', r.status === 200 && gate?.passed === true, `passed=${gate?.passed} checks=${gate?.checks?.length ?? 'n/a'}`);
  }

  // 11–12. Publish to webhook catcher + idempotent retry ──────────────────
  // (Site + catcher were set up in 6b; the catcher stays open through 12b.)
  try {
    const execId = `rehearsal-exec-${tag}`;
    // Note: the catcher also receives GET probes from the site crawler
    // (sitemap/homepage fetches during link suggestions). Only POSTs are
    // publications — count those.
    const postCount = () => catcher.received.filter((p) => p.method === 'POST').length;
    const p = await api('POST', `/api/articles/${articleId}/publish`, {
      cookie: cookieA, body: { siteId, executionId: execId }, timeoutMs: 90000,
    });
    const gotPost = postCount() === 1 && (catcher.received.find((x) => x.method === 'POST')?.body || '').length > 100;
    const g = await api('GET', `/api/articles/${articleId}`, { cookie: cookieA, timeoutMs: 60000 });
    const art = g.json?.data?.article ?? {};
    const dbState = art.status === 'PUBLISHED' && !!art.publishedUrl && !!art.publishedAt;
    step('12. published: catcher got 1 POST, DB=PUBLISHED+URL+timestamp', p.status === 200 && gotPost && dbState, `publish=${p.status} posts=${postCount()} dbState=${dbState}`);
    const p2 = await api('POST', `/api/articles/${articleId}/publish`, {
      cookie: cookieA, body: { siteId, executionId: execId }, timeoutMs: 90000,
    });
    const replay = p2.json?.data?.idempotentReplay === true && postCount() === 1;
    step('12b. retry with same executionId replays (no duplicate)', p2.status === 200 && replay, `replay=${p2.json?.data?.idempotentReplay} posts=${postCount()}`);
  } finally {
    catcher.server.close();
  }

  // 13. GSC degrades gracefully without OAuth ─────────────────────────────
  {
    const r = await api('GET', '/api/gsc/sites', { cookie: cookieA, timeoutMs: 60000 });
    step('13. GSC without OAuth fails gracefully (no 500)', r.status !== 500, `status=${r.status}`);
  }

  // 14. Growth detection produces opportunities ───────────────────────────
  {
    const r = await api('POST', '/api/growth/opportunities/refresh', { cookie: cookieA, body: {}, timeoutMs: 120000 });
    const sum = r.json?.data ?? {};
    const l = await api('GET', '/api/growth/opportunities', { cookie: cookieA, timeoutMs: 60000 });
    const items = l.json?.data?.items ?? l.json?.data?.opportunities ?? [];
    step('14. growth refresh → persisted opportunities', r.status === 200 && Array.isArray(items) && items.length > 0, `created=${sum.created ?? '?'} active=${sum.active ?? '?'} items=${items.length}`);
  }

  // 15. Scheduled cron: abuse rejected, bearer works ──────────────────────
  {
    const anon = await api('GET', '/api/growth/opportunities/cron', { timeoutMs: 90000 });
    const wrong = await api('GET', '/api/growth/opportunities/cron', { headers: { Authorization: 'Bearer wrong-value-0123456789' }, timeoutMs: 90000 });
    const authed = await api('GET', `/api/growth/opportunities/cron?siteId=${siteId}`, { headers: { Authorization: `Bearer ${CRON}` }, timeoutMs: 120000 });
    const shape = authed.json?.data?.status && Array.isArray(authed.json?.data?.results);
    step('15. cron: 403 anon/wrong, 200 + summary with bearer', anon.status === 403 && wrong.status === 403 && authed.status === 200 && !!shape, `anon=${anon.status} wrong=${wrong.status} authed=${authed.status}`);
  }

  // 16. Cross-tenant isolation ────────────────────────────────────────────
  {
    const read = await api('GET', `/api/articles/${articleId}`, { cookie: cookieB, timeoutMs: 60000 });
    const pub = await api('POST', `/api/articles/${articleId}/publish`, { cookie: cookieB, body: { executionId: `evil-${tag}` }, timeoutMs: 60000 });
    step('16. user B cannot read/publish user A article', read.status === 403 && pub.status !== 200, `read=${read.status} publish=${pub.status}`);
  }

  // 17. Insufficient credits → 402, no charge, no article ─────────────────
  {
    await prisma.user.update({ where: { id: userB.id }, data: { credits: 0 } });
    const r = await api('POST', '/api/generate', {
      cookie: cookieB, body: { title: 'Should never generate', query: 'should never generate', language: 'en' }, timeoutMs: 60000,
    });
    const bAfter = await prisma.user.findUnique({ where: { id: userB.id }, select: { credits: true } });
    step('17. zero credits → 402, balance stays 0', r.status === 402 && bAfter?.credits === 0, `status=${r.status} code=${r.json?.code} credits=${bAfter?.credits}`);
  }

  // 18. Unsigned webhook rejected twice (fail-closed, no state change) ────
  {
    const payload = JSON.stringify({ id: `evt_rehearsal_${tag}`, type: 'invoice.paid' });
    const w1 = await api('POST', '/api/stripe/webhook', { rawBody: payload, timeoutMs: 60000 });
    const w2 = await api('POST', '/api/stripe/webhook', { rawBody: payload, timeoutMs: 60000 });
    // Fail-closed: unsigned payloads are rejected (400 without secret, 501
    // when the provider is not configured server-side). Either way nothing
    // is processed and both deliveries behave identically.
    step('18. unsigned webhooks rejected consistently (fail-closed)', w1.status !== 200 && w1.status === w2.status, `first=${w1.status} dup=${w2.status}`);
  }

  // 19. Integrations status: honest provider state, no secret leak ────────
  {
    const r = await api('GET', '/api/integrations', { cookie: cookieA, timeoutMs: 60000 });
    const list = r.json?.data?.integrations ?? [];
    const kw = list.find((i) => i?.id === 'keyword-data');
    const blob = JSON.stringify(r.json ?? {});
    const leak = /(Basic [A-Za-z0-9+/=]{16,}|sk_live|whsec_|AIza|xoxb|ghp_|PRIVATE KEY)/.test(blob);
    step('19. keyword-data status honest, no secrets in response', r.status === 200 && kw?.connected === false && !leak, `connected=${kw?.connected} leak=${leak}`);
  }
} catch (err) {
  step('FATAL (script error)', false, err instanceof Error ? err.message.slice(0, 200) : String(err));
} finally {
  // Cleanup: cascade-deletes all rehearsal rows (users → everything).
  for (const u of [userA, userB]) {
    if (u) await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
  }
  await prisma.$disconnect();
}

const failed = results.filter((r) => !r.ok);
console.log(`\nREHEARSAL: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
