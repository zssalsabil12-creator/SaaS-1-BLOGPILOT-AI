/* Retake dashboard shots with long waits (dev-mode SPA compiles slowly). */
const { chromium } = require('playwright');
const path = require('path');

const BASE = 'http://localhost:3000';
const OUT = path.join(__dirname, 'qa-shots');

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();

  const email = `qa-icons2-${Date.now()}@example.com`;
  const res = await page.request.post(BASE + '/api/auth/signup', {
    data: { email, password: 'QaVisual#2026', name: 'QA Icons2' },
  });
  console.log('signup status:', res.status());

  const navShot = async (url, file) => {
    await page.goto(BASE + url, { waitUntil: 'domcontentloaded', timeout: 120000 });
    // Wait for the topbar h1 to appear (shell rendered), then settle.
    await page.waitForSelector('h1', { timeout: 120000 }).catch(() => {});
    await page.waitForTimeout(6000);
    await page.screenshot({ path: path.join(OUT, file), timeout: 90000, animations: 'disabled' });
    console.log('shot:', file);
  };

  await navShot('/dashboard', 'j1-dashboard-topbar.png');
  await navShot('/dashboard/content-brief', 'j2-pipeline.png');
  await navShot('/dashboard/calendar', 'j3-calendar.png');
  await navShot('/dashboard/connected-sites', 'j4-connected-sites.png');
  await navShot('/dashboard/autopilot', 'j5-autopilot.png');

  await browser.close();
  console.log('done');
})();
