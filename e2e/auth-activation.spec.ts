/**
 * AUTH + ACTIVATION (Phase 13 §2–3): signup → logout → login → dashboard →
 * webhook site → article → detected opportunity → autopilot dry-run.
 * Article + detection run through real handlers; no AI spend (missing-meta
 * path is deterministic). API calls reuse the browser session.
 */
import { test, expect, unique, uiSignup, uiLogin, sessionHeaders } from './fixtures';
import prisma from '@/lib/prisma';

test('signup → logout → login → site → opportunity → dry-run', async ({ page }) => {
  const email = `${unique('e2eauth')}@example.com`;
  const password = 'correct-horse-9';
  await uiSignup(page, { name: 'E2E Auth', email, password });

  // Command Center greets a fresh account with onboarding, not a dead end.
  await expect(page.getByRole('heading', { name: /what should i do today\?/i })).toBeVisible();

  // Logout → login round-trip through the real user menu + form.
  await page.getByRole('button', { name: /E2E Auth/ }).click();
  await page.getByRole('menuitem', { name: /sign out/i }).click();
  await expect(page).toHaveURL(/\/(login)?$/, { timeout: 15_000 });
  await uiLogin(page, email, password);
  await expect(page.getByRole('heading', { name: /what should i do today\?/i })).toBeVisible();

  // Connect a Webhook site (no external calls — local-only destination).
  await page.getByRole('button', { name: /^connected sites$/i }).click();
  await page.getByRole('button', { name: /^add site$/i }).click();
  await page.getByPlaceholder('My Website').fill('E2E Shop');
  await page.getByPlaceholder('https://example.com').fill('https://e2e-shop.example.com');
  await page.locator('select').selectOption('Webhook');
  await page.getByRole('button', { name: /^save site$/i }).click();
  await expect(page.getByText(/e2e-shop\.example\.com/i)).toBeVisible({ timeout: 15_000 });

  // Seed one meta-less article via API, then let real detection find it.
  const me = await prisma.user.findFirstOrThrow({ where: { email } });
  const site = await prisma.connectedSite.findFirstOrThrow({ where: { userId: me.id } });
  const article = await prisma.article.create({
    data: {
      userId: me.id, siteId: site.id, title: 'E2E Pricing Guide',
      slug: `e2e-pricing-${Date.now()}`, content: 'Some solid body text about customer management systems.',
      status: 'PUBLISHED',
    },
  });
  expect(article.excerpt).toBeNull();
  const headers = await sessionHeaders(page);
  const t0 = Date.now();
  const refresh = await page.request.post('/api/growth/opportunities/refresh', { headers, data: {}, timeout: 170_000 });
  console.log(`E2E refresh took ${Date.now() - t0}ms -> ${refresh.status()}`);
  expect(refresh.ok()).toBeTruthy();
  const queue = await page.request.get('/api/growth/opportunities?status=active&limit=50', { headers });
  expect(queue.ok()).toBeTruthy();
  const items = ((await queue.json()).data.items as Array<{ targetId: string | null }>);
  expect(items.some((o) => o.targetId === article.id)).toBe(true);

  // Back in the UI the queue is visible (sidebar navigation, like a user)...
  await page.getByRole('button', { name: /^opportunities$/i }).click();
  await expect(page.getByText(/E2E Pricing Guide/i).first()).toBeVisible({ timeout: 20_000 });
  // ...while direct ?tab= URLs also switch tabs without a reload (deep links).
  await page.goto('/dashboard?tab=autopilot');
  await page.getByRole('button', { name: /dry run/i }).click();
  await expect(page.getByText(/dry run complete|nothing was changed/i)).toBeVisible({ timeout: 30_000 });
});
