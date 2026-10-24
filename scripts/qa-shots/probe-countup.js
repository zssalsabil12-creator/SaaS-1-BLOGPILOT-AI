const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  await p.goto('http://localhost:3000/', { waitUntil: 'networkidle', timeout: 90000 });
  await p.waitForTimeout(2000);
  // Wheel-scroll down toward the trust band like a user (lets Lenis drive).
  const samples = [];
  for (let i = 0; i < 26; i++) {
    await p.mouse.wheel(0, 90);
    await p.waitForTimeout(160);
    if (i % 4 === 0 || i > 20) {
      const s = await p.evaluate(() => {
        const sec = [...document.querySelectorAll('section')].find((s) => (s.innerText || '').toUpperCase().includes('AI CREDITS ON AGENCY'));
        const figs = sec ? [...sec.querySelectorAll('p')].filter((el) => el.className.includes('tabular-nums')).map((el) => el.textContent) : null;
        return { y: Math.round(window.scrollY), figs };
      });
      samples.push(s);
    }
  }
  console.log(JSON.stringify(samples, null, 1));
  console.log('errors:', JSON.stringify(errs));
  await b.close();
})();
