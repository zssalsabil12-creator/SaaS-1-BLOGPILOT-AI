import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { createSessionToken } from '@/lib/auth';
import { POST as wsPost, GET as wsGet } from '@/app/api/agency/workspaces/route';
import { POST as invitePost } from '@/app/api/agency/members/route';
import { POST as acceptPost } from '@/app/api/agency/invites/accept/route';
import { POST as clientPost } from '@/app/api/agency/clients/route';
import { POST as assignPost } from '@/app/api/agency/clients/[id]/sites/route';
import { GET as reportGet } from '@/app/api/agency/reports/client/route';

// Phase 11 §49: workspace / RBAC / invitations, all server-enforced.

process.env['AUTH_SECRET'] ??= 'test-only-auth-secret-for-vitest-phase11';

async function setupUser(tag: string, plan = 'agency') {
  const u = await prisma.user.create({ data: { email: `p11-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@t.dev`, passwordHash: 'x' } });
  await prisma.subscription.create({ data: { userId: u.id, plan, status: 'active' } });
  return { u, token: createSessionToken({ userId: u.id }) };
}

const req = (token: string | null, body?: unknown, url = 'http://localhost/test') =>
  new Request(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

describe('workspaces', () => {
  it('requires the agency plan and isolates owners', async () => {
    const free = await setupUser('wsfree', 'free');
    const agency = await setupUser('wsagency', 'agency');
    try {
      const denied = await wsPost(req(free.token, { name: 'Shop' }));
      expect(denied.status).toBe(402);
      const ok = await wsPost(req(agency.token, { name: 'Acme Agency', brandName: 'Acme SEO' }));
      expect(ok.status).toBe(200);
      const body = await ok.json();
      expect(body.data.workspace.name).toBe('Acme Agency');
      // Owners see only their own workspaces.
      const mine = await wsGet(req(agency.token));
      expect((await mine.json()).data.workspaces).toHaveLength(1);
      const theirs = await wsGet(req(free.token));
      expect((await theirs.json()).data.workspaces).toHaveLength(0);
    } finally {
      await prisma.user.delete({ where: { id: free.u.id } }).catch(() => {});
      await prisma.user.delete({ where: { id: agency.u.id } }).catch(() => {});
    }
  }, 60_000);
});

describe('invitations', () => {
  it('issues single-use expiring links and prevents escalation + replay', async () => {
    const owner = await setupUser('invowner', 'agency');
    const member = await setupUser('invmember', 'free');
    const stranger = await setupUser('invstranger', 'free');
    try {
      const wsId = ((await (await wsPost(req(owner.token, { name: 'W1' }))).json()).data.workspace.id) as string;
      // Owner invites a manager.
      const inv = await invitePost(req(owner.token, { workspaceId: wsId, role: 'manager', email: 'm@x.dev' }));
      expect(inv.status).toBe(200);
      const { inviteUrl } = (await inv.json()).data;
      const token = inviteUrl.split('/invite/')[1] as string;
      expect(token.startsWith('inv_')).toBe(true);

      // Accept works once, grants the exact role.
      const accept = await acceptPost(req(member.token, { token }));
      expect(accept.status).toBe(200);
      expect((await accept.json()).data.role).toBe('manager');
      const membership = await prisma.membership.findUnique({
        where: { workspaceId_userId: { workspaceId: wsId, userId: member.u.id } },
      });
      expect(membership?.role).toBe('manager');

      // Replay is rejected.
      const replay = await acceptPost(req(stranger.token, { token }));
      expect(replay.status).toBe(403);

      // Forged token rejected.
      const forged = await acceptPost(req(stranger.token, { token: 'inv_forgedtoken1234567890' }));
      expect(forged.status).toBe(403);

      // Manager cannot escalate to admin (invites cap at own rank).
      const esc = await invitePost(req(member.token, { workspaceId: wsId, role: 'admin' }));
      expect(esc.status).toBe(403);
      // Manager cannot invite at all (invitations are admin+ by design).
      const okViewer = await invitePost(req(member.token, { workspaceId: wsId, role: 'viewer' }));
      expect(okViewer.status).toBe(403);

      // Stranger (non-member) cannot invite at all.
      const outsider = await invitePost(req(stranger.token, { workspaceId: wsId, role: 'viewer' }));
      expect(outsider.status).toBe(403);
    } finally {
      await prisma.user.delete({ where: { id: owner.u.id } }).catch(() => {});
      await prisma.user.delete({ where: { id: member.u.id } }).catch(() => {});
      await prisma.user.delete({ where: { id: stranger.u.id } }).catch(() => {});
    }
  }, 120_000);

  it('rejects expired invitations', async () => {
    const owner = await setupUser('invexp', 'agency');
    const member = await setupUser('invexpm', 'free');
    try {
      const wsId = ((await (await wsPost(req(owner.token, { name: 'W1' }))).json()).data.workspace.id) as string;
      const inv = await invitePost(req(owner.token, { workspaceId: wsId, role: 'viewer' }));
      const { inviteUrl } = (await inv.json()).data;
      const token = inviteUrl.split('/invite/')[1] as string;
      // Force expiry.
      const { createHash } = await import('node:crypto');
      const hash = createHash('sha256').update(token).digest('hex');
      await prisma.invitation.update({
        where: { tokenHash: hash },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      const res = await acceptPost(req(member.token, { token }));
      expect(res.status).toBe(403);
    } finally {
      await prisma.user.delete({ where: { id: owner.u.id } }).catch(() => {});
      await prisma.user.delete({ where: { id: member.u.id } }).catch(() => {});
    }
  }, 60_000);
});

describe('clients and site assignment', () => {
  it('assigns only owner sites, isolates cross-workspace access', async () => {
    const owner = await setupUser('cliowner', 'agency');
    const other = await setupUser('cliother', 'agency');
    try {
      const wsId = ((await (await wsPost(req(owner.token, { name: 'W1' }))).json()).data.workspace.id) as string;
      const clientId = ((await (await clientPost(req(owner.token, { workspaceId: wsId, name: 'Client A' }))).json()).data.client.id) as string;
      const mine = await prisma.connectedSite.create({
        data: { userId: owner.u.id, name: 'Mine', url: 'https://mine.example.com', platform: 'WordPress' },
      });
      const foreign = await prisma.connectedSite.create({
        data: { userId: other.u.id, name: 'Foreign', url: 'https://foreign.example.com', platform: 'WordPress' },
      });
      // Assigning someone else's site fails closed (404, no leak).
      const bad = await assignPost(req(owner.token, { siteId: foreign.id }), { params: Promise.resolve({ id: clientId }) });
      expect(bad.status).toBe(404);
      // Own site assigns cleanly.
      const good = await assignPost(req(owner.token, { siteId: mine.id }), { params: Promise.resolve({ id: clientId }) });
      expect(good.status).toBe(200);
      const row = await prisma.connectedSite.findUnique({ where: { id: mine.id } });
      expect(row?.workspaceId).toBe(wsId);
      expect(row?.clientId).toBe(clientId);
      // Other owner cannot touch the client at all.
      const crossClient = await clientPost(req(other.token, { workspaceId: wsId, name: 'Sneaky' }));
      expect(crossClient.status).toBe(403);
      const crossReport = await reportGet(
        new Request(`http://localhost/test?workspaceId=${wsId}`, { headers: { authorization: `Bearer ${other.token}` } }),
      );
      expect(crossReport.status).toBe(403);
    } finally {
      await prisma.user.delete({ where: { id: owner.u.id } }).catch(() => {});
      await prisma.user.delete({ where: { id: other.u.id } }).catch(() => {});
    }
  }, 120_000);
});

describe('member data access', () => {
  it('viewer reads workspace rows, cannot mutate, never sees personal rows', async () => {
    const owner = await setupUser('mdowner', 'agency');
    const viewer = await setupUser('mdviewer', 'free');
    try {
      const wsId = ((await (await wsPost(req(owner.token, { name: 'W1' }))).json()).data.workspace.id) as string;
      const site = await prisma.connectedSite.create({
        data: { userId: owner.u.id, name: 'Client site', url: 'https://client.example.com', platform: 'WordPress', workspaceId: wsId },
      });
      const personal = await prisma.article.create({
        data: { userId: owner.u.id, title: 'Personal diary', slug: `diary-${Date.now()}`, content: 'private', status: 'DRAFT' },
      });
      const shared = await prisma.article.create({
        data: { userId: owner.u.id, siteId: site.id, title: 'Client post', slug: `client-${Date.now()}`, content: 'work', status: 'DRAFT' },
      });
      // Invite viewer + accept.
      const inv = await invitePost(req(owner.token, { workspaceId: wsId, role: 'viewer' }));
      const token = ((await inv.json()).data.inviteUrl as string).split('/invite/')[1];
      const accepted = await acceptPost(req(viewer.token, { token }));
      expect(accepted.status).toBe(200);

      const { GET: articlesGet } = await import('@/app/api/articles/route');
      // Viewer reads the workspace article…
      const read = await articlesGet(new Request(`http://localhost/test?siteId=${site.id}`, {
        headers: { authorization: `Bearer ${viewer.token}` },
      }));
      expect(read.status).toBe(200);
      expect(JSON.stringify(await read.json())).toContain('Client post');
      // …but never the owner's personal rows (unscoped list is workspace-only).
      const list = await articlesGet(new Request('http://localhost/test', {
        headers: { authorization: `Bearer ${viewer.token}` },
      }));
      expect(list.status).toBe(200);
      const listBody = JSON.stringify(await list.json());
      expect(listBody).toContain('Client post');
      expect(listBody).not.toContain('Personal diary');
      // Viewer cannot mutate (manager+ required).
      const { PATCH } = await import('@/app/api/articles/[id]/route');
      const denied = await PATCH(
        new Request('http://localhost/test', {
          method: 'PATCH',
          headers: { authorization: `Bearer ${viewer.token}`, 'content-type': 'application/json' },
          body: JSON.stringify({ title: 'Hacked' }),
        }),
        { params: Promise.resolve({ id: shared.id }) },
      );
      expect(denied.status).toBe(403);
      expect((await prisma.article.findUnique({ where: { id: shared.id } }))?.title).toBe('Client post');
      void personal;
    } finally {
      await prisma.user.delete({ where: { id: owner.u.id } }).catch(() => {});
      await prisma.user.delete({ where: { id: viewer.u.id } }).catch(() => {});
    }
  }, 120_000);
});
