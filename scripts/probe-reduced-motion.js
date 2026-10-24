/* Probe: what does a reduced-motion visitor see vs a normal one? */
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=d3d11'] });
  for (const rm of ['reduce', 'no-preference']) {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: rm,
    });
    const page = await ctx.newPage();
    await page.goto('http://localhost:3000/', { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page
      .waitForFunction(
        () => document.querySelector('[data-scene-state]')?.getAttribute('data-scene-state') !== 'loading',
        null,
        { timeout: 60000 },
      )
      .catch(() => {});
    await page.waitForTimeout(1500);
    const state = await page.evaluate(() => document.querySelector('[data-scene-state]')?.getAttribute('data-scene-state'));
    await page.screenshot({ path: `scripts/qa-shots/probe-rm-${rm}.png` });
    console.log(rm, '→ scene-state:', state);
    await ctx.close();
  }
  await browser.close();
})();
