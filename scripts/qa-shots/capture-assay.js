const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const shots = [
    { name: 'assay-desktop', width: 1440, height: 900 },
    { name: 'assay-mobile', width: 390, height: 844 },
  ];

  for (const shot of shots) {
    const page = await browser.newPage({
      viewport: { width: shot.width, height: shot.height },
    });
    await page.goto('http://localhost:3000/', { waitUntil: 'networkidle', timeout: 90000 });
    await page.waitForTimeout(2500);
    await page.screenshot({
      path: `scripts/qa-shots/${shot.name}.png`,
      fullPage: false,
    });
    // Also a mid-scroll shot to see the signal field + assembly
    await page.evaluate(() => window.scrollTo(0, window.innerHeight * 0.9));
    await page.waitForTimeout(1200);
    await page.screenshot({
      path: `scripts/qa-shots/${shot.name}-scroll.png`,
      fullPage: false,
    });
    await page.close();
    console.log(`captured ${shot.name}`);
  }

  await browser.close();
  console.log('done');
})();
