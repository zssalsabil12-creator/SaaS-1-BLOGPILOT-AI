/* Live QA for the 3D World landing (desktop + mobile). */
const { chromium } = require('playwright');

const BASE = 'http://localhost:3000';
const OUT = 'scripts/qa-shots';

(async () => {
  const browser = await chromium.launch({
    args: ['--use-angle=d3d11', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'],
  });
  const report = { desktop: {}, mobile: {} };
  const captureConsole = (page, store) => {
    page.on('console', (m) => {
      if (m.type() === 'error') store.errors.push(m.text().slice(0, 300));
    });
    page.on('pageerror', (e) => store.errors.push('PAGEERROR: ' + String(e).slice(0, 300)));
  };

  /* ── desktop ─────────────────────────────────────────────────────────── */
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const store = report.desktop;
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
    await page.waitForTimeout(1200);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${OUT}/world-d1-hero.png` });

    const snapTo = async (id, path) => {
      await page.evaluate((sectionId) => {
        document.getElementById(sectionId)?.scrollIntoView({ block: 'start' });
      }, id);
      await page.waitForTimeout(3000);
      await page.screenshot({ path });
    };

    await snapTo('opportunity', `${OUT}/world-d2-findings.png`);
    await snapTo('capabilities', `${OUT}/world-d3-capabilities.png`);
    await snapTo('dashboard', `${OUT}/world-d4-dashboard.png`);
    await snapTo('pricing', `${OUT}/world-d5-pricing.png`);

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${OUT}/world-d6-footer.png` });

    store.hasCanvas = (await page.locator('canvas').count()) > 0;
    await ctx.close();
  }

  /* ── mobile ──────────────────────────────────────────────────────────── */
  {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 1,
    });
    const page = await ctx.newPage();
    const store = report.mobile;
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
    await page.waitForTimeout(1200);

    await page.screenshot({ path: `${OUT}/world-m1-hero.png` });

    await page.evaluate(() => {
      document.getElementById('capabilities')?.scrollIntoView({ block: 'start' });
    });
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${OUT}/world-m2-capabilities.png` });

    /* mobile drawer flow */
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(1500);
    if (await page.getByRole('button', { name: 'Open menu' }).count()) {
      await page.getByRole('button', { name: 'Open menu' }).click();
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${OUT}/world-m3-drawer.png` });
      await page.getByRole('button', { name: 'Close menu' }).click();
      await page.waitForTimeout(400);
    }

    store.hasCanvas = (await page.locator('canvas').count()) > 0;
    await ctx.close();
  }

  console.log(JSON.stringify(report, null, 2));
  await browser.close();
})();
