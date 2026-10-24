/* Fast audit: all 39 tools — does the page have any interactive input, and where? */
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const path = require('path');

const BASE = 'http://localhost:3000';
const dirs = execSync('dir /b /ad src\\app\\free-tools', { cwd: path.join(__dirname, '..') })
  .toString().split(/\r?\n/).filter((d) => d && d !== 'page.tsx' && !d.includes('.'));

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const bad = [];
  for (const t of dirs) {
    try {
      await page.goto(`${BASE}/free-tools/${t}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForTimeout(2200);
      const info = await page.evaluate(() => {
        const input = document.querySelector('textarea, input[type=text], input[type=url], input[type=number], input[type=file], input:not([type=password]):not([type=hidden])');
        const y = input ? Math.round(input.getBoundingClientRect().top + window.scrollY) : null;
        return { hasInput: !!input, y };
      });
      const flag = !info.hasInput ? 'NO-INPUT' : info.y > 700 ? 'TOOL-BELOW-FOLD' : 'ok';
      if (flag !== 'ok') bad.push(`${t}: ${flag} (y=${info.y})`);
      console.log(flag === 'ok' ? `ok  ${t}` : `${flag}  ${t} y=${info.y}`);
    } catch (e) {
      bad.push(`${t}: ERROR ${e.message.slice(0, 80)}`);
    }
  }
  console.log('\n=== ISSUES ===\n' + bad.join('\n'));
  await browser.close();
})();
