import { chromium } from '@playwright/test';

const url = process.argv[2] || 'http://localhost:3000/';

async function rawServerHtml() {
  const res = await fetch(url);
  const html = await res.text();
  const m = html.match(/<div className="bg-foreground text-background[^"]*"/);
  return m ? m[0] : 'NOT_FOUND';
}

const serverBar = await rawServerHtml();

const browser = await chromium.launch();
const page = await browser.newPage();
const consoleErrors = [];
const pageErrors = [];

page.on('console', (msg) => {
  const text = msg.text();
  if (msg.type() === 'error' || /hydration|mismatch/i.test(text)) {
    consoleErrors.push(`[${msg.type()}] ${text.slice(0, 500)}`);
  }
});
page.on('pageerror', (e) => pageErrors.push(e.message.slice(0, 500)));

const navResponse = await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(3000);

const clientBar = await page.evaluate(() => {
  const bar = document.querySelector('div.bg-foreground.text-background');
  return bar ? bar.className : 'NOT_FOUND';
});

console.log('=== SERVER raw bar class ===');
console.log(serverBar);
console.log('=== CLIENT live bar class ===');
console.log(clientBar);
console.log('=== NAV status ===', navResponse?.status());
console.log('=== PAGE ERRORS (' + pageErrors.length + ') ===');
pageErrors.forEach((e) => console.log(' -', e));
console.log('=== CONSOLE ERRORS (' + consoleErrors.length + ') ===');
consoleErrors.forEach((e) => console.log(' -', e));
console.log('=== VERDICT ===');
const serverHasNew = serverBar.includes('relative overflow-hidden');
const clientHasNew = clientBar.includes('relative overflow-hidden');
if (pageErrors.length === 0 && consoleErrors.length === 0) {
  console.log('CLEAN: no hydration errors in a real browser. App is 100% clean.');
} else if (serverHasNew !== clientHasNew) {
  console.log(`VERSION_SKEW: server=${serverHasNew ? 'NEW' : 'OLD'} client=${clientHasNew ? 'NEW' : 'OLD'} sur la meme machine.`);
} else {
  console.log('REAL_ERROR_IN_BROWSER: mismatch reproduced even with clean profile.');
}
await browser.close();