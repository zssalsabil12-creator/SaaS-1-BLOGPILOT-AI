/* Focused dashboard capture: waits for the workspace shell to be ready. */
const { chromium } = require('playwright');
const path = require('path');

const BASE = 'http://localhost:3000';
const OUT = path.join(__dirname, 'qa-shots');

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const shot = (p) => page.screenshot({ path: p, timeout: 90000, animations: 'disabled' });

  const email = `qa-shell-${Date.now()}@example.com`;
  await page.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 120000 });
  const res = await page.request.post(BASE + '/api/auth/signup', {
    data: { email, password: 'QaVisual#2026', name: 'QA Shell' },
  });
  console.log('signup:', res.status());

  await page.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded', timeout: 120000 });
  // Wait until the workspace sidebar renders (loading gate gone).
  await page.waitForSelector('nav[aria-label*="Workspace"], aside, [class*="sidebar"]', { timeout: 90000 }).catch(() => {});
  await page.waitForTimeout(12000);
  await shot(path.join(OUT, '10-dashboard-ready.png'));

  await page.setViewportSize({ width: 1200, height: 860 });
  await page.waitForTimeout(1500);
  await shot(path.join(OUT, '11-dashboard-1200.png'));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1500);
  await shot(path.join(OUT, '12-dashboard-mobile.png'));

  console.log('done');
  await browser.close();
})();
