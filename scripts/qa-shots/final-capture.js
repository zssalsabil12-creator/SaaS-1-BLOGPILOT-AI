const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  // Desktop: hero + trust band
  const d = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await d.goto('http://localhost:3000/', { waitUntil: 'networkidle', timeout: 90000 });
  await d.waitForTimeout(2500);
  await d.screenshot({ path: 'scripts/qa-shots/final-desktop-hero.png', timeout: 60000, animations: 'disabled' });
  await d.evaluate(() => window.scrollTo(0, 760));
  await d.waitForTimeout(2400);
  await d.screenshot({ path: 'scripts/qa-shots/final-desktop-trust.png', timeout: 60000, animations: 'disabled' });
  await d.close();
  // Mobile: figure region
  const m = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await m.goto('http://localhost:3000/', { waitUntil: 'networkidle', timeout: 90000 });
  await m.waitForTimeout(2200);
  await m.evaluate(() => window.scrollTo(0, 560));
  await m.waitForTimeout(1500);
  await m.screenshot({ path: 'scripts/qa-shots/final-mobile-figure.png', timeout: 60000, animations: 'disabled' });
  await m.close();
  await b.close();
  console.log('done');
})();
