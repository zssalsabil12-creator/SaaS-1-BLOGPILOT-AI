const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto('http://localhost:3000/', { waitUntil: 'networkidle', timeout: 90000 });
  await p.waitForTimeout(2500);
  const hostTop = await p.evaluate(() => {
    const host = document.querySelector('div[style*="1500px"]');
    return host ? Math.round(host.getBoundingClientRect().top + window.scrollY) : null;
  });
  console.log('assembly hostTop:', hostTop);
  for (const [name, pr] of [['mid', 0.55], ['open', 1.0]]) {
    await p.evaluate((v) => window.scrollTo(0, v), hostTop + pr * 570);
    await p.waitForTimeout(1600);
    await p.screenshot({ path: 'scripts/qa-shots/asm-' + name + '.png', clip: { x: 790, y: 60, width: 640, height: 780 } });
  }
  await b.close();
  console.log('done');
})();
