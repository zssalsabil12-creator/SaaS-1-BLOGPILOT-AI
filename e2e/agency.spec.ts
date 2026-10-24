/**
 * AGENCY (Phase 13 §2): workspace → client → assign → invite → role →
 * report, across two real browser contexts. No email: the one-time link is
 * copied from the UI like a user would.
 */
import { test, expect, unique, uiSignup } from './fixtures';
import prisma from '@/lib/prisma';

test('owner creates workspace, invites member, member sees workspace + report', async ({ page, context, browser }) => {
  const ownerEmail = `${unique('e2eowner')}@example.com`;
  const memberEmail = `${unique('e2emember')}@example.com`;
  await uiSignup(page, { name: 'E2E Owner', email: ownerEmail, password: 'correct-horse-9' });

  // Agency plan doors the workspace creation (set like billing would).
  const owner = await prisma.user.findFirstOrThrow({ where: { email: ownerEmail } });
  await prisma.subscription.update({ where: { userId: owner.id }, data: { plan: 'agency' } });
  // A site to assign later (webhook = no external calls).
  const site = await prisma.connectedSite.create({
    data: { userId: owner.id, name: 'Client Shop', url: 'https://client-shop.example.com', platform: 'Webhook' },
  });

  // Workspace + client through the real UI.
  await page.getByRole('button', { name: /^agency$/i }).click();
  await page.getByPlaceholder('New workspace name').fill('E2E Agency');
  await page.getByRole('button', { name: /^create$/i }).click();
  await expect(page.getByText(/workspace created/i)).toBeVisible({ timeout: 15_000 });
  await page.getByPlaceholder('New client name').fill('Client A');
  await page.getByRole('button', { name: /add client/i }).click();
  await expect(page.getByText(/client created/i)).toBeVisible({ timeout: 15_000 });

  // Assign the site to the client.
  await page.getByText('Client Shop').first().waitFor({ timeout: 15_000 });
  const created = await prisma.connectedSite.findFirstOrThrow({ where: { userId: owner.id } });
  await page.getByTestId(`assign-client-${created.id}`).click();
  await page.getByRole('option', { name: 'Client A' }).click();
  await page.getByRole('button', { name: /^assign$/i }).click();
  await expect(page.getByText(/assigned/i)).toBeVisible({ timeout: 15_000 });
  // The assigned row unmounts on reload — wait for quiescence before inviting.
  await expect(page.getByTestId(`assign-client-${created.id}`)).toBeHidden({ timeout: 30_000 });

  // Invite a member; capture the one-time link from the UI.
  await page.getByPlaceholder('teammate@agency.com').fill(memberEmail);
  await page.getByRole('button', { name: /invite member/i }).click();
  const inviteBox = page.getByText(/\/invite\/inv_/).first();
  await expect(inviteBox).toBeVisible({ timeout: 15_000 });
  const inviteUrl = (await inviteBox.textContent())?.trim() ?? '';
  expect(inviteUrl).toMatch(/\/invite\/inv_/);

  // Member signs up in a SEPARATE context, accepts, sees the workspace.
  const memberCtx = await browser.newContext();
  const memberPage = await memberCtx.newPage();
  try {
    await memberPage.goto('/signup');
    await memberPage.getByLabel(/name/i).fill('E2E Member');
    await memberPage.getByLabel(/email/i).fill(memberEmail);
    await memberPage.getByLabel(/^password/i).fill('correct-horse-9');
    await memberPage.getByRole('button', { name: /create free account/i }).click();
    await expect(memberPage).toHaveURL(/\/dashboard/, { timeout: 20_000 });
    await memberPage.goto(inviteUrl);
    await memberPage.getByRole('button', { name: /accept invitation/i }).click();
    await expect(memberPage.getByText(/joined as viewer/i)).toBeVisible({ timeout: 15_000 });

    // Member's agency view shows the workspace with the viewer role.
    await memberPage.goto('/dashboard?tab=agency');
    await expect(memberPage.getByText('E2E Agency').first()).toBeVisible({ timeout: 15_000 });
    await expect(memberPage.getByText(/your role: viewer/i)).toBeVisible();
  } finally {
    await memberCtx.close();
  }

  // Owner generates a branded client report.
  await page.goto('/dashboard?tab=reports');
  await page.getByRole('button', { name: /generate report/i }).click();
  await expect(page.getByText(/executive summary/i)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/verified revenue/i).last()).toBeVisible();
});
