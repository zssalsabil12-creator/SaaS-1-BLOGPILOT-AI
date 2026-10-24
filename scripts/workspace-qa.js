/* Live QA for the authenticated workspace (dashboard). */
const { chromium } = require('playwright');

const BASE = 'http://localhost:3000';
const OUT = 'scripts/qa-shots';
const EMAIL = 'preview@blogpilot.ai';
const PASSWORD = 'preview-pass-2026';

const TABS = [
  ['command', 'ws-command'],
  ['opportunities', 'ws-opportunities'],
  ['analytics', 'ws-analytics'],
  ['revenue', 'ws-revenue'],
  ['generate-article', 'ws-generate'],
  ['settings', 'ws-settings'],
  ['billing', 'ws-billing'],
];

async function ensureSession(context) {
  const res = await context.request.post(`${BASE}/api/auth/signup`, {
    data: { email: EMAIL, password: PASSWORD, name: 'Preview Operator' },
  });
  if (!res.ok()) {
    const res2 = await context.request.post(`${BASE}/api/auth/login`, {
      data: { email: EMAIL, password: PASSWORD },
    });
    if (!res2.ok()) throw new Error(`auth failed: ${res2.status()}`);
  }
  const cookies = await context.cookies();
  if (!cookies.some((c) => c.name === 'auth_session')) {
    throw new Error('no session cookie was stored');
  }
}

(async () => {
  const browser = await chromium.launch({
    args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const report = { desktop: {}, mobile: {} };
  const errors = [];

  /* ── desktop ── */
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ensureSession(ctx);
    const page = await ctx.newPage();
    page.on('console', (m) => {
      if (m.type() === 'error' && !m.text().includes('401')) errors.push(m.text().slice(0, 220));
    });
    page.on('pageerror', (e) => errors.push('PAGEERROR: ' + String(e).slice(0, 220)));

    for (const [tab, name] of TABS) {
      await page.goto(`${BASE}/dashboard/${tab}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
      await page.waitForTimeout(6000);
      await page.screenshot({ path: `${OUT}/${name}.png` });
    }
    report.desktop.tabs = TABS.length;
    await ctx.close();
  }

  /* ── mobile ── */
  {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 1,
    });
    await ensureSession(ctx);
    const page = await ctx.newPage();
    await page.goto(`${BASE}/dashboard/command`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForTimeout(6000);
    await page.screenshot({ path: `${OUT}/ws-mobile.png` });
    report.mobile.tabs = 1;
    await ctx.close();
  }

  report.errors = errors;
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
})();
