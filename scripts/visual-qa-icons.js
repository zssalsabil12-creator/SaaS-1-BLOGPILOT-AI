/* Visual QA: verify icon/design polish (ai-rewriter, header-checker, dashboard topbar). */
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

  // Signup QA account
  const email = `qa-icons-${Date.now()}@example.com`;
  const res = await page.request.post(BASE + '/api/auth/signup', {
    data: { email, password: 'QaVisual#2026', name: 'QA Icons' },
  });
  console.log('signup status:', res.status());

  // Free tools — the two fixed tools
  await nav(BASE + '/free-tools/ai-rewriter', 4000);
  await shot(path.join(OUT, 'i1-ai-rewriter.png'));
  await nav(BASE + '/free-tools/http-header-checker', 4000);
  await shot(path.join(OUT, 'i2-header-checker.png'));

  // Dashboard topbar (command center)
  await nav(BASE + '/dashboard', 8000);
  await shot(path.join(OUT, 'i3-dashboard-topbar.png'));

  // Content pipeline + calendar (new tabs render)
  await nav(BASE + '/dashboard/content-brief', 6000);
  await shot(path.join(OUT, 'i4-pipeline.png'));
  await nav(BASE + '/dashboard/calendar', 6000);
  await shot(path.join(OUT, 'i5-calendar.png'));

  // Connected sites (platform icons fixed)
  await nav(BASE + '/dashboard/connected-sites', 6000);
  await shot(path.join(OUT, 'i6-connected-sites.png'));

  // Autopilot (outcome badges fixed)
  await nav(BASE + '/dashboard/autopilot', 6000);
  await shot(path.join(OUT, 'i7-autopilot.png'));

  console.log('done — shots in', OUT);
  await browser.close();
})();
