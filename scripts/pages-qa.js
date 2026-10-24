/* Live QA for the public (non-landing) marketing pages. */
const { chromium } = require('playwright');

const BASE = 'http://localhost:3000';
const OUT = 'scripts/qa-shots';

const PAGES = [
  ['/features', 'page-features'],
  ['/pricing', 'page-pricing'],
  ['/about', 'page-about'],
  ['/faq', 'page-faq'],
  ['/free-tools', 'page-free-tools'],
  ['/compare', 'page-compare'],
  ['/methodology', 'page-methodology'],
  ['/contact', 'page-contact'],
  ['/guides', 'page-guides'],
  ['/free-tools/seo-page-audit', 'page-tool'],
  ['/login', 'page-login'],
  ['/privacy', 'page-privacy'],
];

(async () => {
  const browser = await chromium.launch({
    args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
  });
  const report = {};
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('401')) errors.push(m.text().slice(0, 200));
  });
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + String(e).slice(0, 200)));

  for (const [route, name] of PAGES) {
    const res = await page.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForTimeout(1800);
    await page.screenshot({ path: `${OUT}/${name}.png` });
    report[route] = { status: res ? res.status() : 0 };
  }

  report.errors = errors;
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
})();
