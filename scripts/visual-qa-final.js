/* Final prod-server QA: key pages screenshot + console error check. */
const { chromium } = require('playwright');
const path = require('path');

const BASE = 'http://localhost:3000';
const OUT = path.join(__dirname, 'qa-shots');

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + String(e).slice(0, 200)));

  const email = `qa-final-${Date.now()}@example.com`;
  const res = await page.request.post(BASE + '/api/auth/signup', {
    data: { email, password: 'QaVisual#2026', name: 'QA Final' },
  });
  console.log('signup:', res.status());

  const navShot = async (url, file, wait = 4000) => {
    await page.goto(BASE + url, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForTimeout(wait);
    await page.screenshot({ path: path.join(OUT, file), timeout: 90000, animations: 'disabled' });
    console.log('shot:', file);
  };

  await navShot('/', 'f1-home.png');
  await navShot('/free-tools', 'f2-hub.png');
  await navShot('/dashboard', 'f3-dashboard.png', 6000);
  await navShot('/dashboard/content-brief', 'f4-pipeline.png', 5000);
  await navShot('/dashboard/autopilot', 'f5-autopilot.png', 5000);

  console.log('console errors:', JSON.stringify(errors.slice(0, 10), null, 2));
  await browser.close();
})();
