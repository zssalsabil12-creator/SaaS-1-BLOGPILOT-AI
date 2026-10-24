const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.goto('http://localhost:3000/', { waitUntil: 'networkidle', timeout: 90000 });
  await p.waitForTimeout(2500);
  await p.screenshot({ path: 'scripts/qa-shots/mobile-hero.png', fullPage: false });
  const m = await p.evaluate(() => {
    const wrap = [...document.querySelectorAll('div')].find(d => (d.getAttribute('class') || '').indexOf('lg:hidden') === 0 && d.children.length === 5 && d.getAttribute('aria-hidden') !== null);
    const cards = wrap ? [...wrap.children].map((el) => {
      const card = el.querySelector('div.relative.border');
      const r = card.getBoundingClientRect();
      return { y: Math.round(r.top), h: Math.round(r.height), w: Math.round(r.width) };
    }) : null;
    const fig = document.querySelector('div[style*="1500px"]');
    const figR = fig ? fig.getBoundingClientRect() : null;
    const big = [...document.querySelectorAll('p,span,div')].filter(el => el.children.length === 0 && (el.textContent || '').trim().match(/^2,000$|^2000$/));
    return {
      compactCards: cards,
      gaps: cards ? cards.slice(1).map((c, i) => c.y - cards[i].y) : null,
      figBox: figR ? { top: Math.round(figR.top), h: Math.round(figR.height) } : null,
      trust2000: big.length,
      trustTexts: big.map(el => el.textContent.trim()),
    };
  });
  console.log(JSON.stringify(m, null, 1));
  if (m.figBox) {
    await p.evaluate((y) => window.scrollTo(0, y), Math.max(0, m.figBox.top - 80));
    await p.waitForTimeout(1200);
    await p.screenshot({ path: 'scripts/qa-shots/mobile-figure.png' });
  }
  await b.close();
  console.log('done');
})();
