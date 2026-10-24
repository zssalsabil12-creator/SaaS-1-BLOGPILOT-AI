/* Capture console errors on dashboard pages (dev overlay showed 1 issue). */
const { chromium } = require('playwright');

const BASE = 'http://localhost:3000';

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + String(e).slice(0, 300)));

  const email = `qa-console-${Date.now()}@example.com`;
  await page.request.post(BASE + '/api/auth/signup', {
    data: { email, password: 'QaVisual#2026', name: 'QA Console' },
  });

  for (const p of ['/dashboard', '/dashboard/content-brief', '/dashboard/calendar', '/dashboard/connected-sites', '/dashboard/autopilot', '/free-tools/ai-rewriter']) {
    await page.goto(BASE + p, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForTimeout(5000);
  }
  console.log(JSON.stringify(errors.slice(0, 20), null, 2));
  await browser.close();
})();
