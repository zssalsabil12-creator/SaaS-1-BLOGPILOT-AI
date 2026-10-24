/**
 * Shared browser-E2E fixtures (Phase 13). Unique `e2e-` data per test, hard
 * cleanup afterwards. No paid provider calls, no real checkouts, no OAuth:
 * every flow uses local-only paths (webhook sites, client-side tools,
 * deterministic fallbacks, seeded rows).
 */
import { test as base, expect, type Page } from '@playwright/test';
import prisma from '@/lib/prisma';

export { expect };

export const unique = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const createdUserIds: string[] = [];

export async function seedUser(email: string, plan = 'free'): Promise<string> {
  const u = await prisma.user.create({ data: { email, passwordHash: 'x' } });
  await prisma.subscription.create({ data: { userId: u.id, plan, status: 'active' } });
  createdUserIds.push(u.id);
  return u.id;
}

export async function cleanupUsers() {
  for (const id of createdUserIds.splice(0)) {
    await prisma.user.delete({ where: { id } }).catch(() => {});
  }
}

/** Sign up through the real form. Returns when the dashboard loads. */
export async function uiSignup(page: Page, opts: { name: string; email: string; password: string; from?: string }) {
  const url = opts.from ? `/signup?from=${opts.from}` : '/signup';
  await page.goto(url);
  await page.getByLabel(/name/i).fill(opts.name);
  await page.getByLabel(/email/i).fill(opts.email);
  await page.getByLabel(/^password/i).fill(opts.password);
  await page.getByRole('button', { name: /create free account/i }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
}

/** Log in through the real form. */
export async function uiLogin(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/^password/i).fill(password);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 20_000 });
}

/** Bearer headers from the browser's real session cookie (httpOnly-safe). */
export async function sessionHeaders(page: Page): Promise<Record<string, string>> {
  const cookies = await page.context().cookies();
  const session = cookies.find((c) => c.name === 'auth_session')?.value;
  if (!session) throw new Error('no session cookie — log in first');
  return { Authorization: `Bearer ${session}` };
}

/** No horizontal overflow on the current viewport. */
export async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const de = document.documentElement;
    return de.scrollWidth - window.innerWidth;
  });
  expect(overflow).toBeLessThanOrEqual(1);
}

export const test = base.extend({
  autoCleanup: [async ({}, use) => {
    await use();
    await cleanupUsers();
  }, { auto: true }],
});
