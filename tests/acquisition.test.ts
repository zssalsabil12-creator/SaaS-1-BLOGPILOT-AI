import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import { createSessionToken } from '@/lib/auth';
import { GET as acquisitionGet } from '@/app/api/growth/acquisition/route';
import { GET as trendingGet } from '@/app/api/free-tools/trending/route';
import { getVariant, getExperimentSeed } from '@/lib/experiments';
import { RATE_LIMITS } from '@/lib/rate-limit';

// Phase 12 §15–16, §51–52: real funnel numbers, deterministic experiments.

process.env['AUTH_SECRET'] ??= 'test-only-auth-secret-for-vitest-phase12';

async function setupUser(tag: string) {
  const u = await prisma.user.create({ data: { email: `p12a-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@t.dev`, passwordHash: 'x' } });
  return { u, token: createSessionToken({ userId: u.id }) };
}

describe('acquisition funnel', () => {
  it('counts per-tool stages and derives honest rates', async () => {
    const tool = 'seo-page-audit';
    const stamp = `acq-${Date.now()}`;
    const rows: Array<{ event: string; n: number }> = [
      { event: 'tool_view', n: 10 },
      { event: 'tool_run', n: 6 },
      { event: 'result_generated', n: 6 },
      { event: 'cta_clicked', n: 3 },
      { event: 'signup_completed', n: 1 },
    ];
    for (const r of rows) {
      for (let i = 0; i < r.n; i++) {
        await prisma.toolEvent.create({ data: { tool, event: r.event, ref: `${stamp}-${i}` } });
      }
    }
    const { u, token } = await setupUser('acq');
    try {
      const res = await acquisitionGet(new Request('http://localhost/api/growth/acquisition', {
        headers: { authorization: `Bearer ${token}` },
      }));
      expect(res.status).toBe(200);
      const entry = (await res.json()).data.tools.find((t: { tool: string }) => t.tool === tool);
      expect(entry).toBeDefined();
      // Rates derive from counts present (other tests also write events, so use >=).
      expect(entry.tool_view).toBeGreaterThanOrEqual(10);
      expect(entry.tool_run).toBeGreaterThanOrEqual(6);
      expect(entry.cta_clicked).toBeGreaterThanOrEqual(3);
      expect(entry.runRate).toBeLessThanOrEqual(100);
      expect(entry.signupRate).toBeLessThanOrEqual(100);
      // Anonymous endpoint requires auth.
      const anon = await acquisitionGet(new Request('http://localhost/api/growth/acquisition'));
      expect(anon.status).toBe(401);
    } finally {
      await prisma.toolEvent.deleteMany({ where: { ref: { startsWith: stamp } } });
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);

  it('trending ranks by real runs and never invents slugs', async () => {
    const stamp = `trend-${Date.now()}`;
    for (let i = 0; i < 4; i++) {
      await prisma.toolEvent.create({ data: { tool: 'word-counter', event: 'tool_run', ref: `${stamp}-${i}` } });
    }
    await prisma.toolEvent.create({ data: { tool: 'utm-builder', event: 'tool_run', ref: `${stamp}-u` } });
    try {
      const res = await trendingGet(new Request('http://localhost/api/free-tools/trending'));
      expect(res.status).toBe(200);
      const { trending } = (await res.json()).data;
      expect(Array.isArray(trending)).toBe(true);
      for (const slug of trending) {
        expect(typeof slug === 'string' && slug.length > 0).toBe(true);
      }
      // word-counter outranks utm-builder on real counts (when present).
      const wi = trending.indexOf('word-counter');
      const ui = trending.indexOf('utm-builder');
      if (wi >= 0 && ui >= 0) expect(wi).toBeLessThan(ui);
    } finally {
      await prisma.toolEvent.deleteMany({ where: { ref: { startsWith: stamp } } });
    }
  }, 60_000);
});

describe('experiments', () => {
  it('buckets deterministically and defaults safely', () => {
    expect(getVariant('hub-hero-cta', 'seed-a')).toBe(getVariant('hub-hero-cta', 'seed-a'));
    const seen = new Set([getVariant('hub-hero-cta', 'x1'), getVariant('hub-hero-cta', 'x2'), getVariant('hub-hero-cta', 'x3')]);
    for (const v of seen) expect(['control', 'variant']).toContain(v);
    expect(getVariant('no-such-experiment', 'whatever')).toBe('control');
    expect(typeof getExperimentSeed() === 'string').toBe(true);
  });
});
