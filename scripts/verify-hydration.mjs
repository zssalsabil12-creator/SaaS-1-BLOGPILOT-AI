import { chromium } from '@playwright/test';

const res = await fetch('http://localhost:3000');
const html = await res.text();

// Check for old code markers in server HTML
const hasOldBar = html.includes('bg-foreground text-background">') && !html.includes('relative overflow-hidden');
const hasBgBrandDot = html.includes('rounded-full bg-brand"');
const hasOldOpacity = html.includes('opacity-80">AUTUMN');

console.log('=== SERVER HTML CHECKS ===');
console.log('Old utility bar (no overflow-hidden):', hasOldBar);
console.log('Old bg-brand dot:', hasBgBrandDot);
console.log('Old opacity-80 text:', hasOldOpacity);

// Check client rendering
const browser = await chromium.launch();
const page = await browser.newPage();
const consoleErrors = [];
const pageErrors = [];

page.on('console', (msg) => {
  const text = msg.text();
  if (msg.type() === 'error' || /hydration|mismatch/i.test(text)) {
    consoleErrors.push(text.slice(0, 500));
  }
});
page.on('pageerror', (e) => pageErrors.push(e.message.slice(0, 500)));

await page.goto('http://localhost:3000', { waitUntil: 'networkidle', timeout: 60000 });
await page.waitForTimeout(3000);

const clientBar = await page.evaluate(() => {
  const bar = document.querySelector('div.bg-foreground.text-background');
  return bar ? bar.className : 'NOT_FOUND';
});

console.log('\n=== CLIENT BAR ===');
console.log(clientBar);
console.log('\n=== PAGE ERRORS (' + pageErrors.length + ') ===');
pageErrors.forEach(e => console.log(' -', e));
console.log('=== CONSOLE ERRORS (' + consoleErrors.length + ') ===');
consoleErrors.forEach(e => console.log(' -', e));

if (pageErrors.length === 0 && consoleErrors.length === 0) {
  console.log('\n=== VERDICT: CLEAN ===');
} else {
  console.log('\n=== VERDICT: ERRORS FOUND ===');
}

await browser.close();
