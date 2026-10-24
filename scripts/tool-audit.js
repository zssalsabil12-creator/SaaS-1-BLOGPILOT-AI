/* Screenshot diverse free tools to audit which look text-only vs real tool UIs. */
const { chromium } = require('playwright');
const path = require('path');

const BASE = 'http://localhost:3000';
const OUT = path.join(__dirname, 'qa-shots');
const TOOLS = [
  'word-counter',
  'seo-page-audit',
  'keyword-density',
  'open-graph-preview',
  'robots-txt-generator',
  'ai-content-detector',
  'indexnow-pinger',
  'sitemap-analyzer',
];

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
  for (const t of TOOLS) {
    try {
      await page.goto(`${BASE}/free-tools/${t}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
      await page.waitForTimeout(3500);
      await page.screenshot({ path: path.join(OUT, `tool-${t}.png`), timeout: 60000, animations: 'disabled' });
      // Measure: where is the first input relative to the fold?
      const info = await page.evaluate(() => {
        const input = document.querySelector('textarea, input[type=text], input[type=url], input[type=number]');
        if (!input) return { hasInput: false };
        const r = input.getBoundingClientRect();
        const y = r.top + window.scrollY;
        return { hasInput: true, firstInputY: Math.round(y), fold: window.innerHeight };
      });
      console.log(t, JSON.stringify(info));
    } catch (e) {
      console.log(t, 'ERROR', e.message);
    }
  }
  await browser.close();
})();
