import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { POST as signupPost } from '@/app/api/auth/signup/route';
import { POST as loginPost } from '@/app/api/auth/login/route';
import { POST as logoutPost } from '@/app/api/auth/logout/route';
import { POST as sitesPost } from '@/app/api/sites/route';
import { POST as articlesPost } from '@/app/api/articles/route';
import { POST as refreshPost } from '@/app/api/growth/opportunities/refresh/route';
import { GET as oppsGet } from '@/app/api/growth/opportunities/route';
import { POST as dryRunPost } from '@/app/api/growth/autopilot/dry-run/route';
import { GET as commandGet } from '@/app/api/growth/command/route';
import { GET as activationGet } from '@/app/api/growth/activation/route';
import { POST as eventPost } from '@/app/api/free-tools/event/route';
import { POST as qualityPost } from '@/app/api/articles/[id]/quality-gate/route';

// Phase 11 §39: end-to-end flow coverage via real handlers (no browser
// runner in this repo — the lightest honest option). Each flow exercises
// the production handler chain against a real database.

process.env['AUTH_SECRET'] ??= 'test-only-auth-secret-for-vitest-phase11';

const post = (body: unknown, token?: string) =>
  new Request('http://localhost/test', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });

const get = (token: string | null, url: string) =>
  new Request(url, { headers: token ? { authorization: `Bearer ${token}` } : {} });

async function authHeaders(email: string, password: string): Promise<{ token: string; userId: string }> {
  const login = await loginPost(post({ email, password }));
  expect(login.status).toBe(200);
  const setCookie = login.headers.get('set-cookie') ?? '';
  const token = setCookie.match(/auth_session=([^;]+)/)?.[1] ?? '';
  expect(token.length > 10).toBe(true);
  const body = await login.json();
  return { token, userId: body.user?.id };
}

describe('solo creator flow', () => {
  it('signup → login → site → article → detect → queue → dry-run → command → activation → logout', async () => {
    const email = `e2e-${Date.now()}@t.dev`;
    const password = 'correct-horse-9';
    const name = 'E2E User';

    // Signup provisions credits + free subscription.
    const signup = await signupPost(post({ email, password, name }));
    expect(signup.status).toBe(201);
    const created = await signup.json();
    const userId: string = created.data?.user?.id ?? created.user?.id;
    expect(typeof userId === 'string').toBe(true);
    const dupe = await signupPost(post({ email, password, name }));
    expect(dupe.status).toBe(409);

    // Login verifies the password and yields a session.
    const badLogin = await loginPost(post({ email, password: 'wrong-pass-1' }));
    expect(badLogin.status).toBe(401);
    const { token } = await authHeaders(email, password);

    // Connect a site (free plan: exactly 1).
    const siteRes = await sitesPost(post({ name: 'E2E Site', url: 'https://e2e.example.com', platform: 'WordPress' }, token));
    // WordPress connection test may fail without network — accept either outcome honestly.
    const siteBody = await siteRes.json();
    let siteId: string;
    if (siteRes.status === 200 && siteBody.data?.site?.id) {
      siteId = siteBody.data.site.id as string;
    } else {
      const direct = await prisma.connectedSite.create({
        data: { userId, name: 'E2E Site', url: 'https://e2e.example.com', platform: 'Webhook' },
      });
      siteId = direct.id;
    }
    // Second site breaches the free plan.
    const over = await sitesPost(post({ name: 'Extra', url: 'https://extra.example.com', platform: 'WordPress' }, token));
    expect(over.status).toBe(402);

    // Create an article missing its meta description.
    const artRes = await articlesPost(post({
      title: 'E2E CRM Pricing Guide', content: 'Some solid body text about customer management systems.', siteId,
    }, token));
    expect(artRes.status).toBe(201);
    const articleId = ((await artRes.json()).data.article.id) as string;

    // Real detection finds the missing-meta opportunity.
    const refresh = await refreshPost(post({}, token));
    expect(refresh.status).toBe(200);
    const queue = await oppsGet(get(token, 'http://localhost/api/growth/opportunities?status=active&limit=50'));
    const items = (await queue.json()).data.items as Array<{ id: string; targetId: string | null }>;
    expect(items.some((o) => o.targetId === articleId)).toBe(true);

    // Autopilot dry-run evaluates without mutating.
    const dry = await dryRunPost(post({ siteId }, token));
    expect(dry.status).toBe(200);
    expect((await dry.json()).data.dryRun).toBe(true);

    // Command + activation reflect the journey so far.
    const cmd = await commandGet(get(token, 'http://localhost/api/growth/command'));
    expect((await cmd.json()).data.metrics.openOpportunities.value).toBeGreaterThan(0);
    const act = await activationGet(get(token, 'http://localhost/api/growth/activation'));
    const steps = (await act.json()).data.steps as Array<{ id: string; done: boolean }>;
    const byId = new Map(steps.map((s) => [s.id, s.done]));
    expect(byId.get('site')).toBe(true);
    expect(byId.get('opportunity')).toBe(true);
    expect(byId.get('article')).toBe(true);

    // Quality gate runs on the article (no publish without credentials).
    const qg = await qualityPost(post({}, token), { params: Promise.resolve({ id: articleId }) });
    expect([200, 422]).toContain(qg.status);

    // Monetization → verified revenue with a clearly-marked test event.
    const { POST: revenueImportPost } = await import('@/app/api/revenue/import/route');
    const extId = `e2e-test-revenue-${Date.now()}`;
    const today = new Date().toISOString().slice(0, 10);
    const article = await prisma.article.findFirst({ where: { id: articleId }, select: { slug: true } });
    const row = { date: today, currency: 'USD', amount: '25.00', externalId: extId, article: article?.slug ?? articleId, note: 'E2E test event — not real revenue' };
    const preview = await revenueImportPost(post({ rows: [row], preview: true }, token));
    expect(preview.status).toBe(200);
    expect((await preview.json()).data.preview.valid).toHaveLength(1);
    const commit = await revenueImportPost(post({ rows: [row], preview: false }, token));
    expect(commit.status).toBe(200);
    expect((await commit.json()).data.imported).toBe(1);
    // Re-importing the same externalId is a duplicate, not double revenue.
    const dupeImport = await revenueImportPost(post({ rows: [row], preview: false }, token));
    expect((await dupeImport.json()).data.imported).toBe(0);
    const cmdAfter = await commandGet(get(token, 'http://localhost/api/growth/command'));
    expect((await cmdAfter.json()).data.metrics.verifiedRevenue30d.cents).toBe(2500);

    // Logout ends the session.
    const logout = await logoutPost(post({}, token));
    expect([200, 302]).toContain(logout.status);

    await prisma.user.delete({ where: { id: userId } }).catch(() => {});
  }, 180_000);
});

describe('free-tool acquisition flow', () => {
  it('tool_view → CTA → signup with ref → activation joins the journey', async () => {
    const ref = `e2e-ref-${Date.now()}`;
    const view = await eventPost(post({ tool: 'seo-page-audit', event: 'tool_view', ref }));
    expect((await view.json()).data.recorded).toBe(true);
    const run = await eventPost(post({ tool: 'seo-page-audit', event: 'result_generated', ref }));
    expect((await run.json()).data.recorded).toBe(true);

    const email = `e2efunnel-${Date.now()}@t.dev`;
    const signup = await signupPost(post({ email, password: 'correct-horse-9', name: 'Funnel' }));
    expect(signup.status).toBe(201);
    const signupBody = await signup.json();
    const userId: string = signupBody.data?.user?.id ?? signupBody.user?.id;
    // Simulate the signup_completed event the page fires with the same ref.
    const done = await eventPost(post({ tool: 'seo-page-audit', event: 'signup_completed', ref }));
    expect((await done.json()).data.recorded).toBe(true);

    const { createSessionToken } = await import('@/lib/auth');
    const token = createSessionToken({ userId });
    const act = await activationGet(get(token, `http://localhost/api/growth/activation?ref=${ref}`));
    const acq = (await act.json()).data.acquisition;
    expect(acq).toMatchObject({ ref, views: 1, runs: 1 });

    await prisma.toolEvent.deleteMany({ where: { ref } });
    await prisma.user.delete({ where: { id: userId } }).catch(() => {});
  }, 120_000);
});
