import { describe, expect, it } from 'vitest';
import prisma from '@/lib/prisma';
import {
  ACTION_RISK, ACTION_EXECUTOR, ACTION_ROLLBACK, ALL_ACTIONS,
  matrixVerdict, isGrantable,
} from '@/lib/autopilot/risk';
import { resolveSitePolicy, isQuietNow, DEFAULTS } from '@/lib/autopilot/policy';
import { effectivePriority, BONUS_CAP } from '@/lib/autopilot/select';

// Phase 9 §49: policy matrix + levels + priority reuse.

describe('risk model invariants', () => {
  it('covers every action with risk, executor, and rollback', () => {
    expect(ALL_ACTIONS.length).toBeGreaterThan(10);
    for (const a of ALL_ACTIONS) {
      expect(['SAFE', 'LOW', 'MEDIUM', 'HIGH']).toContain(ACTION_RISK[a]);
      expect(['internal', 'proposal']).toContain(ACTION_EXECUTOR[a]);
      expect(ACTION_ROLLBACK[a].length).toBeGreaterThan(10);
    }
  });

  it('keeps HIGH-risk and proposal-only actions out of auto-execution', () => {
    for (const a of ALL_ACTIONS) {
      if (ACTION_RISK[a] === 'HIGH') {
        for (const level of [0, 1, 2, 3] as const) {
          expect(matrixVerdict(a, level, true)).toBe('never');
        }
      }
      if (ACTION_EXECUTOR[a] === 'proposal' && ACTION_RISK[a] === 'MEDIUM') {
        // Proposal-only MEDIUM can never be granted for L3 auto.
        expect(isGrantable(a)).toBe(false);
      }
    }
  });

  it('never allows delete-content or publish to be granted', () => {
    expect(isGrantable('delete-content')).toBe(false);
    expect(isGrantable('publish')).toBe(false);
    expect(matrixVerdict('delete-content', 3, true)).toBe('never');
    expect(matrixVerdict('publish', 3, true)).toBe('never');
  });
});

describe('permission matrix by level', () => {
  it('L0/L1 never auto-execute anything (HIGH returns never = never-auto)', () => {
    for (const a of ALL_ACTIONS) {
      const v0 = matrixVerdict(a, 0, false);
      const v1 = matrixVerdict(a, 1, false);
      expect(v0 === 'approval' || v0 === 'never').toBe(true);
      expect(v1 === 'approval' || v1 === 'never').toBe(true);
      // Non-HIGH actions queue for approval at L0/L1 (decide layer routes
      // 'never' HIGH verdicts to approval/report — covered in decide tests).
      if (ACTION_RISK[a] !== 'HIGH') {
        expect(v0).toBe('approval');
        expect(v1).toBe('approval');
      }
    }
  });

  it('L2 auto-executes SAFE+LOW, gates MEDIUM/HIGH', () => {
    expect(matrixVerdict('analyze', 2, false)).toBe('auto');
    expect(matrixVerdict('draft-title', 2, false)).toBe('auto');
    expect(matrixVerdict('apply-metadata', 2, false)).toBe('auto');
    expect(matrixVerdict('add-faq', 2, false)).toBe('auto');
    expect(matrixVerdict('add-internal-link', 2, false)).toBe('auto');
    expect(matrixVerdict('disable-broken-affiliate', 2, false)).toBe('auto');
    expect(matrixVerdict('apply-cta', 2, false)).toBe('approval');
    expect(matrixVerdict('apply-product-box', 2, true)).toBe('approval'); // L2 ignores grants
    expect(matrixVerdict('refresh-article', 2, true)).toBe('approval');
  });

  it('L3 auto-executes granted MEDIUM only', () => {
    expect(matrixVerdict('apply-metadata', 3, false)).toBe('auto');
    expect(matrixVerdict('apply-cta', 3, false)).toBe('approval');
    expect(matrixVerdict('apply-cta', 3, true)).toBe('auto');
    expect(matrixVerdict('apply-product-box', 3, true)).toBe('auto');
    expect(matrixVerdict('refresh-article', 3, true)).toBe('approval'); // proposal-only: not grantable
  });
});

describe('site policy resolution', () => {
  it('maps assist/review/autopilot to L0/L1/L2 and honors the growth opt-in for L3', async () => {
    const u = await prisma.user.create({ data: { email: `p9-pol-${Date.now()}@t.dev`, passwordHash: 'x' } });
    try {
      const mk = (automationLevel: string, agentPermissions: unknown) =>
        prisma.connectedSite.create({
          data: { userId: u.id, name: 'S', url: 'https://example.com', platform: 'WP', automationLevel, agentPermissions: agentPermissions as never },
        });
      const s0 = await mk('assist', {});
      const s1 = await mk('review', {});
      const s2 = await mk('autopilot', {});
      const s3 = await mk('autopilot', { growth: true });
      const weird = await mk('something-else', null);
      try {
        expect((await resolveSitePolicy(u.id, s0.id))?.level).toBe(0);
        expect((await resolveSitePolicy(u.id, s1.id))?.level).toBe(1);
        expect((await resolveSitePolicy(u.id, s2.id))?.level).toBe(2);
        expect((await resolveSitePolicy(u.id, s3.id))?.level).toBe(3);
        expect((await resolveSitePolicy(u.id, weird.id))?.level).toBe(1); // unknown → safe assisted
        expect((await resolveSitePolicy(u.id, s3.id))?.mode).toBe('growth');
        // Phase 9: publish never auto-executes, even when configured otherwise.
        const forced = await mk('autopilot', { growth: true, maxPublishesPerRun: 5 });
        try {
          expect((await resolveSitePolicy(u.id, forced.id))?.maxPublishesPerRun).toBe(0);
        } finally {
          await prisma.connectedSite.delete({ where: { id: forced.id } }).catch(() => {});
        }
        // Foreign site is invisible.
        expect(await resolveSitePolicy('no-such-user', s0.id)).toBeNull();
        // Defaults are safe and bounded.
        const p = await resolveSitePolicy(u.id, s2.id);
        expect(p?.dailyActionLimit).toBe(DEFAULTS.dailyActionLimit);
        expect(p?.allowCategories.length).toBe(7);
      } finally {
        for (const s of [s0, s1, s2, s3, weird]) {
          await prisma.connectedSite.delete({ where: { id: s.id } }).catch(() => {});
        }
      }
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);

  it('parses guardrail overrides and drops unknown action names', async () => {
    const u = await prisma.user.create({ data: { email: `p9-pol2-${Date.now()}@t.dev`, passwordHash: 'x' } });
    try {
      const s = await prisma.connectedSite.create({
        data: {
          userId: u.id, name: 'S', url: 'https://example.com', platform: 'WP',
          automationLevel: 'autopilot',
          agentPermissions: {
            growth: true, allowCategories: ['seo', 'bogus'], blockedActions: ['publish', 'nuke-everything'],
            autoActions: ['apply-cta'], requireApproval: ['add-faq'],
            dailyActionLimit: 3, quietHours: { start: '23:00', end: '07:00' },
            paused: true, pauseReason: 'testing',
          } as never,
        },
      });
      try {
        const p = await resolveSitePolicy(u.id, s.id);
        expect(p?.level).toBe(3);
        expect(p?.allowCategories).toEqual(['seo']);
        expect(p?.blockedActions).toEqual(['publish']);
        expect(p?.autoActions).toEqual(['apply-cta']);
        expect(p?.requireApproval).toEqual(['add-faq']);
        expect(p?.dailyActionLimit).toBe(3);
        expect(p?.quietHours).toEqual({ start: '23:00', end: '07:00' });
        expect(p?.paused).toBe(true);
        expect(p?.pauseReason).toBe('testing');
      } finally {
        await prisma.connectedSite.delete({ where: { id: s.id } }).catch(() => {});
      }
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});

describe('quiet hours', () => {
  const at = (h: number, m = 0) => {
    const d = new Date();
    d.setHours(h, m, 0, 0);
    return d;
  };
  it('detects overnight and daytime windows', () => {
    expect(isQuietNow({ start: '23:00', end: '07:00' }, at(0))).toBe(true);
    expect(isQuietNow({ start: '23:00', end: '07:00' }, at(12))).toBe(false);
    expect(isQuietNow({ start: '23:00', end: '07:00' }, at(23, 30))).toBe(true);
    expect(isQuietNow({ start: '09:00', end: '17:00' }, at(12))).toBe(true);
    expect(isQuietNow({ start: '09:00', end: '17:00' }, at(20))).toBe(false);
    expect(isQuietNow(null, at(3))).toBe(false);
  });
});

describe('effective priority (Phase 3 base + capped bonuses)', () => {
  const clean = {
    verifiedCents90d: 0, gscClickChangePct: null, competitorOvertakeRecent: false,
    observedAiClicks: 0, commercialIntent: false, highValueAiGap: false,
  };
  it('keeps the base score untouched when no signals exist', () => {
    const r = effectivePriority(62, clean);
    expect(r.base).toBe(62);
    expect(r.bonuses).toHaveLength(0);
    expect(r.effective).toBe(62);
  });
  it('rewards verified revenue with measured decline most', () => {
    const r = effectivePriority(50, { ...clean, verifiedCents90d: 2500, gscClickChangePct: -36 });
    expect(r.bonuses[0]).toMatchObject({ reason: expect.stringMatching(/revenue/i), points: 8 });
    expect(r.effective).toBe(58);
  });
  it('caps total bonus and never exceeds 100', () => {
    const r = effectivePriority(97, {
      verifiedCents90d: 99999, gscClickChangePct: -90, competitorOvertakeRecent: true,
      observedAiClicks: 50, commercialIntent: false, highValueAiGap: true,
    });
    const total = r.bonuses.reduce((s, b) => s + b.points, 0);
    expect(total).toBeLessThanOrEqual(BONUS_CAP);
    expect(r.effective).toBeLessThanOrEqual(100);
  });
});
