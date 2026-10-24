/**
 * TEMPORARY redesign verification: captures screenshots of key surfaces.
 * Deleted after review. Creates one user via the real signup form.
 */
import { test, expect, unique, uiSignup, sessionHeaders } from './fixtures';
import prisma from '@/lib/prisma';

const SHOT = (name: string) =>
  `C:/Users/PC/AppData/Local/Temp/opencode/redesign-${name}.png`;

test('redesign screenshots', async ({ page }) => {
  test.setTimeout(420_000);

  // Public landing — settled (entrance animations complete).
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /create\. rank\. grow\. monetize\./i })).toBeVisible();
  await page.waitForTimeout(3500);
  await page.screenshot({ path: SHOT('01-landing'), fullPage: false });

  // Signup → seed real workspace data (webhook site + article + refresh).
  const email = `${unique('e2edesign')}@example.com`;
  await uiSignup(page, { name: 'Design Review', email, password: 'correct-horse-9' });
  await expect(page.getByRole('heading', { name: /what should i do today\?/i })).toBeVisible();
  await page.getByRole('button', { name: /^connected sites$/i }).click();
  await page.getByRole('button', { name: /^add site$/i }).click();
  await page.getByPlaceholder('My Website').fill('Design Shop');
  await page.getByPlaceholder('https://example.com').fill('https://design-shop.example.com');
  await page.locator('select').selectOption('Webhook');
  await page.getByRole('button', { name: /^save site$/i }).click();
  await expect(page.getByText(/design-shop\.example\.com/i)).toBeVisible({ timeout: 15_000 });
  const me = await prisma.user.findFirstOrThrow({ where: { email } });
  const site = await prisma.connectedSite.findFirstOrThrow({ where: { userId: me.id } });
  await prisma.article.create({
    data: {
      userId: me.id, siteId: site.id, title: 'Design Pricing Guide',
      slug: `design-pricing-${Date.now()}`, content: 'Some solid body text about customer management systems.',
      status: 'PUBLISHED',
    },
  });
  const headers = await sessionHeaders(page);
  await page.request.post('/api/growth/opportunities/refresh', { headers, data: {}, timeout: 170_000 });

  // Loaded command center — lead order + figure ledger + plan.
  await page.goto('/dashboard?tab=command');
  await expect(page.getByText(/lead order|today's growth plan|all clear/i).first()).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: SHOT('02-command'), fullPage: true });

  // Opportunities ledger.
  await page.getByRole('button', { name: /^opportunities$/i }).click();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: SHOT('03-opportunities'), fullPage: true });

  // Keywords verdict.
  await page.getByRole('button', { name: /^keywords$/i }).click();
  await expect(page.getByRole('heading', { name: /which keyword should you pursue/i })).toBeVisible();
  await page.getByLabel(/keyword to score/i).fill('best espresso machine under $500');
  await page.getByRole('button', { name: /score keyword/i }).click();
  await expect(page.getByText(/verdict/i).first()).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: SHOT('04-keywords'), fullPage: true });

  // Autopilot.
  await page.goto('/dashboard?tab=autopilot');
  await page.waitForTimeout(2000);
  await page.screenshot({ path: SHOT('05-autopilot'), fullPage: true });

  // Mobile command center.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/dashboard?tab=command');
  await page.waitForTimeout(2000);
  await page.screenshot({ path: SHOT('06-command-mobile'), fullPage: true });

  await prisma.user.delete({ where: { id: me.id } }).catch(() => {});
});
