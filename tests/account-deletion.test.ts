import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { createSessionToken } from '@/lib/auth';
import { DELETE as deleteAccount } from '@/app/api/account/route';
import { hashPassword } from '@/lib/auth';

// Phase 13 §7–9: self-serve deletion is self-only, confirmed, and honest
// about retention. Financial rows go with the account (cascade); anonymous
// analytics and webhook idempotency records survive (no user link).

process.env['AUTH_SECRET'] ??= 'test-only-auth-secret-for-vitest-phase13';

async function setupUser(tag: string, withPassword: boolean) {
  const email = `p13del-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@t.dev`;
  const u = await prisma.user.create({
    data: { email, passwordHash: withPassword ? hashPassword('correct-horse-9') : null },
  });
  await prisma.subscription.create({ data: { userId: u.id, plan: 'pro', status: 'active' } });
  return { u, email, token: createSessionToken({ userId: u.id }) };
}

const delReq = (token: string | null, body: unknown) =>
  new Request('http://localhost/api/account', {
    method: 'DELETE',
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });

describe('account deletion', () => {
  it('deletes self with email + password confirmation, cascades owned data', async () => {
    const { u, email, token } = await setupUser('self', true);
    const site = await prisma.connectedSite.create({
      data: { userId: u.id, name: 'S', url: 'https://example.com', platform: 'Webhook' },
    });
    const article = await prisma.article.create({
      data: { userId: u.id, siteId: site.id, title: 'A', slug: `a-${Date.now()}`, content: 'x', status: 'PUBLISHED' },
    });
    const opp = await prisma.growthOpportunity.create({
      data: {
        userId: u.id, siteId: site.id, key: `p13del:${Date.now()}`, category: 'seo',
        actionType: 'optimize', title: 'T', description: 'D', priorityScore: 50,
        impact: 50, confidence: 'high', effort: 'low', status: 'NEW',
        targetKind: 'article', targetId: article.id, payload: {},
      },
    });
    const rev = await prisma.revenueEvent.create({
      data: {
        userId: u.id, articleId: article.id, occurredAt: new Date(), currency: 'USD',
        amountCents: 100, source: 'csv-import', externalId: `d-${Date.now()}`,
      },
    });
    const toolRow = await prisma.toolEvent.create({ data: { tool: 'word-counter', event: 'tool_view' } });
    const ws = await prisma.workspace.create({ data: { ownerId: u.id, name: 'W' } });

    // Wrong email confirmation refuses without touching anything.
    const wrongEmail = await deleteAccount(delReq(token, { confirmEmail: 'someone@else.dev', password: 'correct-horse-9' }));
    expect(wrongEmail.status).toBe(400);
    expect(await prisma.user.findUnique({ where: { id: u.id } })).not.toBeNull();
    // Wrong password refuses.
    const wrongPass = await deleteAccount(delReq(token, { confirmEmail: email, password: 'nope-nope-1' }));
    expect(wrongPass.status).toBe(403);

    const res = await deleteAccount(delReq(token, { confirmEmail: email, password: 'correct-horse-9' }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.deleted).toBe(true);
    expect(body.data.manualSteps.join(' ')).toMatch(/payment provider/i);

    // Owned footprint gone (cascade).
    expect(await prisma.user.findUnique({ where: { id: u.id } })).toBeNull();
    expect(await prisma.connectedSite.findUnique({ where: { id: site.id } })).toBeNull();
    expect(await prisma.article.findUnique({ where: { id: article.id } })).toBeNull();
    expect(await prisma.growthOpportunity.findUnique({ where: { id: opp.id } })).toBeNull();
    expect(await prisma.revenueEvent.findUnique({ where: { id: rev.id } })).toBeNull();
    expect(await prisma.workspace.findUnique({ where: { id: ws.id } })).toBeNull();
    expect(await prisma.subscription.findFirst({ where: { userId: u.id } })).toBeNull();
    // Anonymous analytics survive (no user link); session revoked.
    expect(await prisma.toolEvent.findUnique({ where: { id: toolRow.id } })).not.toBeNull();
    const me = await (await import('@/app/api/auth/me/route')).GET(
      new Request('http://localhost/api/auth/me', { headers: { authorization: `Bearer ${token}` } }),
    );
    expect(me.status).toBe(401);
    await prisma.toolEvent.delete({ where: { id: toolRow.id } }).catch(() => {});
  }, 120_000);

  it('cannot delete another account (self-only by construction)', async () => {
    const victim = await setupUser('victim', true);
    const attacker = await setupUser('attacker', true);
    try {
      // There is no target parameter: even the victim's own email + the
      // attacker's session cannot touch the victim (session mismatch first).
      const res = await deleteAccount(delReq(attacker.token, { confirmEmail: victim.email, password: 'correct-horse-9' }));
      // Either email-mismatch (400) — never a foreign deletion.
      expect([400, 403]).toContain(res.status);
      expect(await prisma.user.findUnique({ where: { id: victim.u.id } })).not.toBeNull();
      // Anonymous calls are rejected outright.
      const anon = await deleteAccount(delReq(null, { confirmEmail: victim.email }));
      expect(anon.status).toBe(401);
      expect(await prisma.user.findUnique({ where: { id: victim.u.id } })).not.toBeNull();
    } finally {
      await prisma.user.delete({ where: { id: victim.u.id } }).catch(() => {});
      await prisma.user.delete({ where: { id: attacker.u.id } }).catch(() => {});
    }
  }, 60_000);

  it('OAuth-only accounts confirm by email without a password', async () => {
    const { u, email, token } = await setupUser('oauth', false);
    try {
      const res = await deleteAccount(delReq(token, { confirmEmail: email }));
      expect(res.status).toBe(200);
      expect(await prisma.user.findUnique({ where: { id: u.id } })).toBeNull();
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);

  it('member deletion removes the membership but preserves the workspace', async () => {
    const owner = await setupUser('wowner', true);
    const member = await setupUser('wmember', true);
    try {
      const ws = await prisma.workspace.create({ data: { ownerId: owner.u.id, name: 'W' } });
      await prisma.membership.create({ data: { workspaceId: ws.id, userId: member.u.id, role: 'viewer' } });
      const site = await prisma.connectedSite.create({
        data: { userId: owner.u.id, name: 'S', url: 'https://example.com', platform: 'Webhook', workspaceId: ws.id },
      });
      const res = await deleteAccount(delReq(member.token, { confirmEmail: member.email, password: 'correct-horse-9' }));
      expect(res.status).toBe(200);
      expect(await prisma.workspace.findUnique({ where: { id: ws.id } })).not.toBeNull();
      expect(await prisma.connectedSite.findUnique({ where: { id: site.id } })).not.toBeNull();
      expect(await prisma.membership.findFirst({ where: { workspaceId: ws.id, userId: member.u.id } })).toBeNull();
    } finally {
      await prisma.user.delete({ where: { id: owner.u.id } }).catch(() => {});
      await prisma.user.delete({ where: { id: member.u.id } }).catch(() => {});
    }
  }, 60_000);
});
