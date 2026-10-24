/* Final visual confirmation after hydration fix. */
const { chromium } = require('playwright');
const path = require('path');

const BASE = 'http://localhost:3000';
const OUT = path.join(__dirname, 'qa-shots');

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 120)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 120)); });

  await page.goto(BASE + '/free-tools', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForTimeout(5000);
  const ctaText = await page.locator('a[href*="content-opportunity-analyzer"]').first().textContent().catch(() => 'n/a');
  await page.screenshot({ path: path.join(OUT, 'g1-hub-final.png'), timeout: 90000, animations: 'disabled' });

  const email = `qa-last-${Date.now()}@example.com`;
  await page.request.post(BASE + '/api/auth/signup', { data: { email, password: 'QaVisual#2026', name: 'QL' } });
  await page.goto(BASE + '/dashboard', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: path.join(OUT, 'g2-dashboard-final.png'), timeout: 90000, animations: 'disabled' });

  console.log('hub CTA text:', JSON.stringify(ctaText));
  console.log('errors:', errs.length ? JSON.stringify(errs.slice(0, 8)) : 'none');
  await browser.close();
})();
