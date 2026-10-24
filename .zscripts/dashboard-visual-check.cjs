const process = require('node:process');
process.loadEnvFile('.env');
process.loadEnvFile('.env.local');
const crypto = require('node:crypto');
const { chromium } = require('@playwright/test');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const email = 'layout-check-' + Date.now() + '@example.test';
function sessionToken(user) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error('AUTH_SECRET is unavailable for the temporary visual-check session');
  const payload = Buffer.from(JSON.stringify({
    userId: user.id, email: user.email, name: user.name,
    exp: Date.now() + 10 * 60 * 1000,
  })).toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return payload + '.' + signature;
}
(async () => {
  let browser, user;
  try {
    user = await prisma.user.create({ data: { email, name: 'Temporary Layout QA', passwordHash: 'x' } });
    await prisma.subscription.create({ data: { userId: user.id, plan: 'free', status: 'active' } });
    const token = sessionToken(user);
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1351, height: 610 }, deviceScaleFactor: 1 });
    await context.addCookies([{ name: 'auth_session', value: token, url: 'http://localhost:3000', httpOnly: true, sameSite: 'Lax' }]);
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', e => pageErrors.push(e.message));
    await page.goto('http://localhost:3000/dashboard/keywords', { waitUntil: 'domcontentloaded', timeout: 90000 });
    await page.waitForSelector('.bp-workspace-sidebar', { state: 'attached', timeout: 90000 });
    await page.waitForSelector('.bp-command-topbar', { state: 'attached', timeout: 90000 });
    await page.waitForTimeout(1000);
    const metrics = await page.evaluate(() => {
      const pick = (selector) => {
        const el = document.querySelector(selector);
        if (!el) return null;
        const r = el.getBoundingClientRect(), s = getComputedStyle(el);
        return {
          x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height),
          right: Math.round(r.right), bottom: Math.round(r.bottom), position: s.position, display: s.display,
          marginLeft: s.marginLeft, marginRight: s.marginRight, left: s.left, rightStyle: s.right,
          transform: s.transform, translate: s.translate, insetInlineStart: s.insetInlineStart,
          offsetLeft: el.offsetLeft, offsetParent: el.offsetParent?.className,
        };
      };
      return {
        url: location.pathname,
        viewport: { width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth },
        publicHeader: pick('.site-header'),
        workspace: pick('.blogpilot-workspace-shell'),
        shell: pick('.blogpilot-command-shell'),
        sidebar: pick('.bp-workspace-sidebar'),
        topbar: pick('.bp-command-topbar'),
        content: pick('#workspace-main'),
        mainScroll: pick('.main-scroll'),
        keywordInput: pick('input[aria-label="Keyword to score"]'),
        pageHeading: pick('.bp-command-page-wrap h1'),
      };
    });
    await page.screenshot({ path: '.zscripts/dashboard-visual-check.png' });
    const good = metrics.url === '/dashboard/keywords' &&
      !metrics.publicHeader &&
      metrics.workspace?.x === 0 &&
      metrics.sidebar?.x === 0 &&
      metrics.sidebar?.width >= 240 &&
      metrics.topbar?.x >= metrics.sidebar.right - 1 &&
      metrics.content?.x >= metrics.sidebar.right - 1 &&
      metrics.viewport.scrollWidth <= metrics.viewport.width + 1 &&
      Boolean(metrics.keywordInput);
    console.log(JSON.stringify({ ok: good && pageErrors.length === 0, metrics, pageErrors }, null, 2));
    process.exitCode = good && pageErrors.length === 0 ? 0 : 1;
  } catch (error) {
    console.log(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }));
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (user) {
      await prisma.user.delete({ where: { id: user.id } })
        .then(() => console.log(JSON.stringify({ temporaryAccountRemoved: true })))
        .catch(() => console.log(JSON.stringify({ temporaryAccountRemoved: false })));
    }
    await prisma.$disconnect();
  }
})().catch(error => { console.error(error); process.exit(1); });
