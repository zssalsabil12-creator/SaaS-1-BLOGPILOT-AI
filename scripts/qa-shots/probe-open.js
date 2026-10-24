const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.goto('http://localhost:3000/', { waitUntil: 'networkidle', timeout: 90000 });
  await p.waitForTimeout(2500);
  const hostTop = await p.evaluate(() => {
    const host = document.querySelector('div[style*="1500px"]');
    const r = host.getBoundingClientRect();
    return { top: Math.round(r.top + window.scrollY), h: Math.round(r.height) };
  });
  console.log('host:', JSON.stringify(hostTop));
  for (const target of [hostTop.top + 0.5 * hostTop.h, hostTop.top + 0.85 * hostTop.h]) {
    await p.evaluate((v) => window.scrollTo(0, v), target);
    await p.waitForTimeout(2000);
    const state = await p.evaluate(() => {
      const wrap = [...document.querySelectorAll('div')].find(d => (d.getAttribute('class') || '').indexOf('hidden lg:block') === 0 && d.children.length === 5);
      const rects = wrap ? [...wrap.children].map((el) => {
        const card = el.querySelector('div.relative.border');
        const r = card.getBoundingClientRect();
        return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), vis: r.bottom > 0 && r.top < innerHeight };
      }) : null;
      return { scrollY: Math.round(window.scrollY), rects };
    });
    console.log('target', Math.round(target), '=>', JSON.stringify(state));
  }
  await p.screenshot({ path: 'scripts/qa-shots/asm-scrolled.png' });
  await b.close();
})();
