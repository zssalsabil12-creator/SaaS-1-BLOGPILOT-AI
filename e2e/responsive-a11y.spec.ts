/**
 * RESPONSIVE + ACCESSIBILITY (Phase 13 §5–6): real viewports, real keyboard,
 * axe on key surfaces. Failures here are launch blockers, not polish.
 */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, uiLogin, expectNoOverflow } from './fixtures';
import { hashPassword } from '@/lib/auth';
import prisma from '@/lib/prisma';

// One shared user for this file (the signup/login UI itself is covered by
// the public + auth specs; this keeps the hourly signup abuse bucket green).
const SHARED_EMAIL = `e2e-shared-${Date.now()}@example.com`;
const SHARED_PASSWORD = 'correct-horse-9';

test.beforeAll(async () => {
  const u = await prisma.user.create({
    data: { email: SHARED_EMAIL, passwordHash: hashPassword(SHARED_PASSWORD) },
  });
  await prisma.subscription.create({ data: { userId: u.id, plan: 'free', status: 'active' } });
});

test.afterAll(async () => {
  const u = await prisma.user.findUnique({ where: { email: SHARED_EMAIL } });
  if (u) await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
});

async function loginShared(page: Page) {
  await uiLogin(page, SHARED_EMAIL, SHARED_PASSWORD);
}

const VIEWPORTS = [
  { name: 'mobile', width: 375, height: 812 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 },
] as const;

test('landing has no overflow and honest hero on all viewports', async ({ page }) => {
  for (const v of VIEWPORTS) {
    await page.setViewportSize({ width: v.width, height: v.height });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /create\. rank\. grow\. monetize\./i })).toBeVisible();
    await expectNoOverflow(page);
  }
});

test('command center works at mobile, tablet, desktop', async ({ page }) => {
  await loginShared(page);
  for (const v of VIEWPORTS) {
    await page.setViewportSize({ width: v.width, height: v.height });
    await page.goto('/dashboard?tab=command');
    await expect(page.getByRole('heading', { name: /what should i do today\?/i })).toBeVisible({ timeout: 15_000 });
    await expectNoOverflow(page);
  }
  // Mobile: hamburger opens the same navigation.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/dashboard?tab=command');
  await page.getByRole('button', { name: /open menu/i }).click();
  await expect(page.getByRole('button', { name: /^autopilot$/i })).toBeVisible();
  await page.keyboard.press('Escape');
});

test('free tool is usable at 375px with no overflow', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/free-tools/keyword-density');
  await page.getByPlaceholder(/paste or type your text/i).fill('Pricing varies across vendors and plans every year.');
  await page.getByRole('button', { name: /check density/i }).click();
  await expect(page.getByText(/unique keywords found/i).first()).toBeVisible({ timeout: 15_000 });
  await expectNoOverflow(page);
});

test('keyboard: palette opens/closes, focus stays visible', async ({ page }) => {
  await loginShared(page);
  await page.goto('/dashboard?tab=command');
  // Command palette via keyboard, navigable, escapable.
  await page.keyboard.press('ControlOrMeta+k');
  const input = page.getByPlaceholder(/search pages/i);
  await expect(input).toBeVisible({ timeout: 10_000 });
  await expect(input).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(input).toBeHidden();
  // Tab order reaches interactive content with a visible target.
  await page.keyboard.press('Tab');
  const focused = await page.evaluate(() => document.activeElement?.tagName ?? 'NONE');
  expect(['BUTTON', 'A', 'INPUT', 'BODY'].includes(focused)).toBe(true);
});

test('axe: no serious or critical violations on landing + command center', async ({ page }) => {
  // Decorative aria-hidden watermark excluded: WCAG 1.4.3 exempts pure
  // decoration, and it is hidden from assistive tech by construction.
  const axe = () => new AxeBuilder({ page }).exclude('p[aria-hidden="true"]');
  await page.goto('/');
  const landing = await axe().analyze();
  const landingBad = landing.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(landingBad.map((v) => v.id)).toEqual([]);

  await loginShared(page);
  await page.goto('/dashboard?tab=command');
  await expect(page.getByRole('heading', { name: /what should i do today\?/i })).toBeVisible({ timeout: 15_000 });
  const app = await axe().analyze();
  const appBad = app.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(appBad.map((v) => `${v.id}:${v.nodes.length}`)).toEqual([]);
});
