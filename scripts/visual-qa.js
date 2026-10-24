/* Visual QA pass: screenshots of public pages + authenticated dashboard. */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = 'http://localhost:3000';
const OUT = path.join(__dirname, 'qa-shots');
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();

  const nav = async (url, ms = 4000) => {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForTimeout(ms);
  };
  const shot = (p) => page.screenshot({ path: p, timeout: 90000, animations: 'disabled' });

  // 1. Landing
  await nav(BASE + '/', 5000);
  await shot(path.join(OUT, '01-landing-top.png'));

  // 2. Free tools hub
  await nav(BASE + '/free-tools', 5000);
  await shot(path.join(OUT, '02-free-tools.png'));

  // 3. Auth (login) page
  await nav(BASE + '/login', 3000);
  await shot(path.join(OUT, '03-login.png'));

  // 4. Sign up QA account via API to reach the dashboard
  const email = `qa-visual-${Date.now()}@example.com`;
  const res = await page.request.post(BASE + '/api/auth/signup', {
    data: { email, password: 'QaVisual#2026', name: 'QA Visual' },
  });
  const body = await res.json().catch(() => ({}));
  console.log('signup status:', res.status());
  if (!res.ok) { console.log(JSON.stringify(body)); }

  // 5. Dashboard — desktop
  await nav(BASE + '/dashboard', 6000);
  await shot(path.join(OUT, '04-dashboard-desktop.png'));

  // 6. Dashboard — narrower (topbar site nav visibility check at 1200px)
  await page.setViewportSize({ width: 1200, height: 860 });
  await page.waitForTimeout(1200);
  await shot(path.join(OUT, '05-dashboard-1200.png'));

  // 7. Dashboard — mobile
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1200);
  await shot(path.join(OUT, '06-dashboard-mobile.png'));

  // 8. Mobile drawer (sidebar + Website section)
  await page.getByRole('button', { name: /open menu/i }).click({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(800);
  await shot(path.join(OUT, '07-mobile-drawer.png'));

  console.log('done — shots in', OUT);
  await browser.close();
})();
