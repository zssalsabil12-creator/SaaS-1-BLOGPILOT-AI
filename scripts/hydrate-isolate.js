/* Isolate which page throws React #418 hydration error. */
const { chromium } = require('playwright');

const BASE = 'http://localhost:3000';
const PAGES = ['/', '/free-tools', '/free-tools/ai-rewriter', '/login', '/signup'];

(async () => {
  const browser = await chromium.launch();
  for (const p of PAGES) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
    await page.goto(BASE + p, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForTimeout(4000);
    console.log(p, '->', errs.length ? errs : 'clean');
    await ctx.close();
  }

  // Authenticated pages
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
  const email = `qa-hydr-${Date.now()}@example.com`;
  await page.request.post(BASE + '/api/auth/signup', { data: { email, password: 'QaVisual#2026', name: 'QH' } });
  for (const p of ['/dashboard', '/dashboard/content-brief', '/dashboard/calendar']) {
    errs.length = 0;
    await page.goto(BASE + p, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForTimeout(5000);
    console.log(p, '->', errs.length ? errs : 'clean');
  }
  await browser.close();
})();
