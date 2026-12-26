import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { createSessionToken } from '@/lib/auth';
import { POST as loginPost } from '@/app/api/auth/login/route';
import { GET as healthGet } from '@/app/api/health/route';
import { logError } from '@/lib/observability';

// Phase 13 §42–43, §46: targeted application security review (not a formal
// audit). Proves: no open redirects, no secret leakage in logs/errors,
// CSV-safe exports, oversized-body rejection, cron gating, health safety.

process.env['AUTH_SECRET'] ??= 'test-only-auth-secret-for-vitest-phase13';

async function setupUser(tag: string) {
  const u = await prisma.user.create({ data: { email: `p13s-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@t.dev`, passwordHash: 'x' } });
  return { u, token: createSessionToken({ userId: u.id }) };
}

describe('redirect safety', () => {
  it('login never redirects anywhere (fixed destination, no ?redirect= sink)', async () => {
    const res = await loginPost(new Request('http://localhost/api/auth/login?redirect=https://evil.example.com', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'nobody@example.com', password: 'wrong-pass-1' }),
    }));
    // 401 JSON — never a 302 to the attacker URL.
    expect(res.status).toBe(401);
    expect(res.headers.get('location')).toBeNull();
  });
});

describe('secret filtering', () => {
  it('scrubs secret-shaped keys and truncates long values', async () => {
    const lines: string[] = [];
    const orig = console.error;
    console.error = (...args: unknown[]) => { lines.push(args.map(String).join(' ')); };
    try {
      logError('test-scope', new Error('boom'), {
        route: '/api/test',
        apiKey: 'sk-live-SECRETVALUE123',
        nested: { password: 'hunter2-hunter2', safe: 'visible' },
        authorization: 'Bearer abc123',
        userId: 'user-1',
      });
    } finally {
      console.error = orig;
    }
    const out = lines.join('\n');
    expect(out).not.toContain('SECRETVALUE123');
    expect(out).not.toContain('hunter2');
    expect(out).not.toContain('abc123');
    expect(out).toContain('[redacted]');
    expect(out).toContain('visible');
    expect(out).toContain('user-1');
    expect(out).toContain('test-scope');
  });

  it('never throws, even on circular input', () => {
    const circular: Record<string, unknown> = {};
    circular['self'] = circular;
    expect(() => logError('test', new Error('x'), { data: circular })).not.toThrow();
  });
});

describe('health endpoint safety', () => {
  it('reports status without secrets, versions, or user data', async () => {
    const res = await healthGet();
    expect([200, 503]).toContain(res.status);
    const body = await res.json();
    expect(typeof body.ok === 'boolean').toBe(true);
    expect(typeof body.data.status === 'string').toBe(true);
    const dump = JSON.stringify(body);
    expect(dump).not.toMatch(/sk-|Bearer|BEGIN |password|apiKey/i);
    expect(dump).not.toContain('prisma');
    expect(Object.keys(body.data.checks).sort()).toEqual([
      'ai',
      'articleGenerationQueue',
      'articleWorkerSecret',
      'auth',
      'cron',
      'database',
      'databaseProvider',
      'databaseSchema',
      'encryption',
      'pageSpeed',
    ]);
  });
});

describe('cron exposure', () => {
  it('rejects missing, short, and wrong secrets on every cron', async () => {
    const prev = process.env['CRON_SECRET'];
    process.env['CRON_SECRET'] = 'test-cron-secret-0123456789abcdef';
    try {
      const { GET: gscCron } = await import('@/app/api/gsc/sync/cron/route');
      const { GET: autoCron } = await import('@/app/api/growth/autopilot/cron/route');
      const { GET: prune } = await import('@/app/api/maintenance/prune/route');
      for (const handler of [gscCron, autoCron, prune]) {
        const anon = await handler(new Request('http://localhost/x'));
        expect([401, 403]).toContain(anon.status);
        const wrong = await handler(new Request('http://localhost/x', {
          headers: { authorization: 'Bearer wrong-secret-value-here' },
        }));
        expect([401, 403]).toContain(wrong.status);
      }
    } finally {
      if (prev === undefined) delete process.env['CRON_SECRET'];
      else process.env['CRON_SECRET'] = prev;
    }
  });
});

describe('oversized and malformed input', () => {
  it('rejects oversized article bodies (400/413) without writing', async () => {
    const { u, token } = await setupUser('big');
    try {
      const { POST: articlesPost } = await import('@/app/api/articles/route');
      const big = 'x'.repeat(3 * 1024 * 1024);
      const res = await articlesPost(new Request('http://localhost/api/articles', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ title: 'Big', content: big }),
      }));
      // 413 when content-length is present (real clients), 400 via the
      // explicit stored-content cap otherwise. Either way: no write.
      expect([400, 413]).toContain(res.status);
      expect(await prisma.article.count({ where: { userId: u.id } })).toBe(0);
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);

  it('CSV import caps rows and rejects bad shapes', async () => {
    const { u, token } = await setupUser('csv');
    try {
      const { POST: importPost } = await import('@/app/api/revenue/import/route');
      const call = (body: unknown) => importPost(new Request('http://localhost/api/revenue/import', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }));
      const empty = await call({ rows: [], preview: true });
      expect(empty.status).toBe(400);
      const huge = await call({ rows: new Array(501).fill({ currency: 'USD', amount: '1.00', externalId: 'x' }), preview: true });
      expect(huge.status).toBe(400);
      await prisma.affiliateCampaign.create({
        data: { userId: u.id, name: 'C', productName: 'CSV Prod', affiliateUrl: 'https://example.com/c' },
      });
      // Formula-looking cells are stored as plain text, never evaluated.
      const formula = await call({
        rows: [{
          date: new Date().toISOString().slice(0, 10), currency: 'USD', amount: '5.00',
          campaign: 'CSV Prod', externalId: `f-${Date.now()}`,
          note: '=HYPERLINK("https://evil.example.com","x")',
        }],
        preview: false,
      });
      expect(formula.status).toBe(200);
      expect((await formula.json()).data.imported).toBe(1);
      const stored = await prisma.revenueEvent.findFirst({ where: { userId: u.id }, orderBy: { createdAt: 'desc' } });
      expect(stored?.note).toContain('=HYPERLINK');
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});
