/**
 * PUBLIC funnel (Phase 13 §2, §4): landing → free tool → result → CTA →
 * signup → command center seed. Local-only tool, no paid calls.
 */
import { test, expect, unique } from './fixtures';

test('landing → keyword tool → signup → command center seed', async ({ page }) => {
  // Landing: positioning is immediate.
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /create\. rank\. grow\. monetize\./i })).toBeVisible();
  await expect(page.getByRole('link', { name: /explore free seo tools/i })).toBeVisible();
  // Pricing states real plans with honest autopilot footnote, no exclusivity fiction.
  // Cards animate in on scroll (whileInView) — bring them into view first.
  await page.locator('#pricing').scrollIntoViewIfNeeded();
  await expect(page.getByText('Starter', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('$29', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/autopilot.*included on every plan/i)).toBeVisible();

  // Free tool: real local analysis, no signup wall.
  await page.goto('/free-tools/keyword-density');
  await page.getByPlaceholder(/paste or type your text/i).fill(
    'Customer relationship management pricing varies widely across vendors and plans. This customer relationship management guide explains pricing clearly.',
  );
  await page.getByPlaceholder(/target keyword/i).fill('customer relationship management');
  await page.getByRole('button', { name: /check density/i }).click();
  await expect(page.getByText(/unique keywords found/i)).toBeVisible({ timeout: 15_000 });

  // Result CTA carries the validated funnel forward (no secrets in URL).
  const cta = page.getByRole('link', { name: /score my keyword/i });
  await expect(cta).toBeVisible();
  const href = await cta.getAttribute('href');
  expect(href).toBe('/signup?from=tool-keyword-density');
  expect(href).not.toMatch(/api[_-]?key|secret|token=|password|credential/i);
  await cta.click();

  // Signup picks up the tool context (banner + seed for later).
  await expect(page.getByText(/pick up where your free tool left off/i)).toBeVisible();
  const email = `${unique('e2e')}@example.com`;
  await page.getByLabel(/name/i).fill('E2E Funnel');
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/^password/i).fill('correct-horse-9');
  await page.getByRole('button', { name: /create free account/i }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });

  // Command Center: first-value seed banner from the tool.
  await expect(page.getByText(/continue from keyword-density/i)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('heading', { name: /what should i do today\?/i })).toBeVisible();
});
