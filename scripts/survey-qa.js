/* Live QA for the Survey landing (desktop + mobile). */
const { chromium } = require('playwright');

const BASE = 'http://localhost:3000';
const OUT = 'scripts/qa-shots';

const SHOTS = [
  { id: 'hero', name: 'survey-d1-hero' },
  { id: 'opportunity', name: 'survey-d2-findings' },
  { id: 'capabilities', name: 'survey-d3-capabilities' },
  { id: 'workflow', name: 'survey-d4-workflow' },
  { id: 'why-one', name: 'survey-d5-engine' },
  { id: 'growth-outcomes', name: 'survey-d6-outcomes' },
  { id: 'dashboard', name: 'survey-d7-desk' },
  { id: 'free-tools', name: 'survey-d8-tools' },
  { id: 'pricing', name: 'survey-d9-pricing' },
  { id: 'faq', name: 'survey-d10-faq' },
  { id: 'cta', name: 'survey-d11-cta' },
];

(async () => {
  const browser = await chromium.launch({
    args: ['--use-angle=d3d11', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'],
  });
  const report = { desktop: {}, mobile: {} };
  const captureConsole = (page, store) => {
    page.on('console', (m) => {
      if (m.type() === 'error') store.errors.push(m.text().slice(0, 260));
    });
    page.on('pageerror', (e) => store.errors.push('PAGEERROR: ' + String(e).slice(0, 260)));
  };

  const run = async (ctx, store, prefix, viewport) => {
    const page = await ctx.newPage();
    store.errors = [];
    captureConsole(page, store);

    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page
      .waitForFunction(
        () => {
          const el = document.querySelector('[data-scene-state]');
          return el ? el.getAttribute('data-scene-state') !== 'loading' : false;
        },
        { timeout: 90000 },
      )
      .then(() => {
        store.sceneState = 'resolved';
      })
      .catch(() => {
        store.sceneState = 'stuck-loading';
      });
    await page.waitForTimeout(2500);

    store.canvas = await page.locator('canvas').count();
    store.webgl = await page.evaluate(() => {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      return gl ? gl.getParameter(gl.VERSION) : 'none';
    });

    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(2200);
    await page.screenshot({ path: `${OUT}/${prefix}-1-hero.png` });

    for (const shot of SHOTS.slice(1)) {
      await page.evaluate((sectionId) => {
        document.getElementById(sectionId)?.scrollIntoView({ block: 'start', behavior: 'instant' });
      }, shot.id);
      await page.waitForTimeout(3400);
      await page.screenshot({ path: `${OUT}/${prefix}-${shot.name}.png` });
    }

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(3400);
    await page.screenshot({ path: `${OUT}/${prefix}-8-footer.png` });

    store.docHeight = await page.evaluate(() => document.body.scrollHeight);
    store.viewport = viewport;
    await ctx.close();
  };

  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await run(ctx, report.desktop, 'survey-d', '1440x900');
  }

  {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 1,
    });
    await run(ctx, report.mobile, 'survey-m', '390x844');
  }

  console.log(JSON.stringify(report, null, 2));
  await browser.close();
})();
