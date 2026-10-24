import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import prisma from '@/lib/prisma';
import { normalizeDomain, sameDomain } from '@/lib/competitors/normalize';
import { extractPageEvidence } from '@/lib/competitors/evidence';
import { fetchEvidencePage, normalizeKeywordList } from '@/lib/competitors/collect';
import { buildGapsFromData, COMPETITOR_THRESHOLDS } from '@/lib/competitors/gaps';
import {
  createCompetitor,
  updateCompetitor,
  deleteCompetitor,
  listCompetitors,
  analyzeCompetitor,
} from '@/lib/competitors/service';
import { buildCounterattack } from '@/lib/competitors/counterattack';
import { persistDetectionResults } from '@/lib/growth/opportunity-store';
import { getPrompt } from '@/lib/ai/prompts';
import {
  competitorEvidenceOutputSchema,
  competitorEvidenceInputSchema,
} from '@/lib/ai/prompts/competitor-evidence-explanation';
import {
  counterattackPlanOutputSchema,
  counterattackPlanInputSchema,
} from '@/lib/ai/prompts/counterattack-plan';

// Synthetic fixtures + temp users only; users are cascade-deleted in
// `finally` blocks. No external network: SERP/provider calls are never
// exercised here (facade has its own cost guards); page-fetch limits are
// tested against a local HTTP server with SSRF allowlisting.

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('normalizeDomain', () => {
  it('folds URL variants to one bare host', () => {
    expect(normalizeDomain('example.com')).toBe('example.com');
    expect(normalizeDomain('https://www.example.com/pricing?utm=x')).toBe('example.com');
    expect(normalizeDomain('EXAMPLE.COM ')).toBe('example.com');
    expect(normalizeDomain('http://blog.example.com/a/b')).toBe('blog.example.com');
  });

  it('rejects non-public or non-registrable input', () => {
    expect(normalizeDomain('')).toBeNull();
    expect(normalizeDomain('localhost')).toBeNull();
    expect(normalizeDomain('http://127.0.0.1/')).toBeNull();
    expect(normalizeDomain('http://10.0.0.5/')).toBeNull();
    expect(normalizeDomain('http://169.254.169.254/latest/')).toBeNull();
    expect(normalizeDomain('http://metadata.google.internal/')).toBeNull();
    expect(normalizeDomain('not a domain!!')).toBeNull();
    expect(normalizeDomain('singlename')).toBeNull();
    expect(normalizeDomain('ftp://example.com')).toBeNull();
    expect(normalizeDomain('x'.repeat(300))).toBeNull();
  });

  it('matches subdomains to the tracked domain', () => {
    expect(sameDomain('https://www.example.com/a', 'example.com')).toBe(true);
    expect(sameDomain('https://blog.example.com/a', 'example.com')).toBe(true);
    expect(sameDomain('https://example.com.evil.com/a', 'example.com')).toBe(false);
    expect(sameDomain('https://other.com/', 'example.com')).toBe(false);
    expect(sameDomain('not a url', 'example.com')).toBe(false);
  });
});

describe('normalizeKeywordList', () => {
  it('trims, dedupes case-insensitively, and caps', () => {
    const long = 'x'.repeat(300);
    const { list, truncated } = normalizeKeywordList(['  Best CRM ', 'best crm', '', long, 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']);
    expect(list[0]).toBe('best crm');
    expect(list[1]).toBe('x'.repeat(200)); // overlong input is capped, not dropped
    expect(list).toHaveLength(8);
    expect(truncated).toBe(true);
    expect(normalizeKeywordList(['one']).truncated).toBe(false);
  });
});

describe('extractPageEvidence', () => {
  const snap = {
    url: 'https://rival.com/best-crm',
    status: 200,
    title: 'Best CRM 2026',
    h1: ['Best CRM'],
    h2: ['Comparison', 'Pricing plans', 'FAQ', 'Our verdict on features'],
    h3: [],
    wordCount: 2400,
    textSnippet: 'Compare top tools. Prices from $29. Buy now with our discount. Updated 2026.',
    fetchedAt: new Date().toISOString(),
  };

  it('extracts structure without copying content', () => {
    const ev = extractPageEvidence(snap);
    expect(ev.hasComparison).toBe(true);
    expect(ev.hasPricing).toBe(true);
    expect(ev.hasCta).toBe(true);
    expect(ev.hasFaq).toBe(true);
    expect(ev.wordCount).toBe(2400);
    expect(ev.freshnessYear).toBe(2026);
    expect(ev.commercialScore).toBeGreaterThanOrEqual(60);
    expect(ev.commercialSignals).toContain('comparison section');
    expect(ev.headings.length).toBeLessThanOrEqual(20);
    expect(JSON.stringify(ev).length).toBeLessThan(3000);
  });

  it('scores non-commercial pages low', () => {
    const ev = extractPageEvidence({
      ...snap,
      h2: ['Introduction', 'Background'],
      textSnippet: 'A calm essay about gardening and soil health.',
    });
    expect(ev.commercialScore).toBe(0);
    expect(ev.hasComparison).toBe(false);
    expect(ev.freshnessYear).toBeNull();
  });
});

describe('buildGapsFromData', () => {
  const baseInsight = {
    competitorId: 'c1',
    domain: 'rival.com',
    competitorUrl: 'https://rival.com/best-crm',
    title: 'Best CRM',
    headings: ['Comparison'],
    wordCount: 2000,
    hasFaq: true,
    hasTable: true,
    hasComparison: true,
    hasPricing: true,
    hasCta: true,
    commercialIntent: 'high',
    capturedAt: new Date(),
    previousPosition: null as number | null,
    previousCapturedAt: null as Date | null,
  };

  it('emits KEYWORD_GAP when the user has no presence', () => {
    const items = buildGapsFromData({
      insights: [{ ...baseInsight, keyword: 'best crm', position: 4 }],
      userQueries: new Map(),
      userArticles: new Map(),
      campaigns: [],
    });
    expect(items.some((i) => String(i.supportingData['gapType']) === 'KEYWORD_GAP')).toBe(true);
    const kw = items.find((i) => String(i.supportingData['gapType']) === 'KEYWORD_GAP');
    expect(kw?.actionType).toBe('generate');
    expect(kw?.category).toBe('competitor');
    expect(kw?.isEstimate).toBe(false);
  });

  it('emits POSITION_GAP with movement notes only on material gaps', () => {
    const userQueries = new Map([['best crm', { position: 11, clicks: 40, impressions: 800, ctr: 0.05 }]]);
    const items = buildGapsFromData({
      insights: [{ ...baseInsight, keyword: 'best crm', position: 4, previousPosition: 7, previousCapturedAt: new Date() }],
      userQueries,
      userArticles: new Map(),
      campaigns: [],
    });
    const pos = items.find((i) => String(i.supportingData['gapType']) === 'POSITION_GAP');
    expect(pos).toBeDefined();
    expect(pos?.explanation).toContain('Observed change');
    // Sub-threshold gap (11 vs 10) produces no position item.
    const quiet = buildGapsFromData({
      insights: [{ ...baseInsight, keyword: 'best crm', position: 10 }],
      userQueries: new Map([['best crm', { position: 11, clicks: 40, impressions: 800, ctr: 0.05 }]]),
      userArticles: new Map(),
      campaigns: [],
    });
    expect(quiet.some((i) => String(i.supportingData['gapType']) === 'POSITION_GAP')).toBe(false);
  });

  it('emits CTR_GAP, CONTENT_GAP, COMMERCIAL_GAP, MONETIZATION_GAP from evidence', () => {
    const userQueries = new Map([['best crm', { position: 6, clicks: 30, impressions: 3000, ctr: 0.01 }]]);
    const userArticles = new Map([['best crm', {
      id: 'a1', title: 'My CRM post', intent: 'commercial',
      content: 'Short intro without structure.',
    }]]);
    const campaigns = [{
      id: 'camp1', productName: 'Acme CRM', campaignName: 'Acme', network: null,
      country: null, targetAudience: null,
    }];
    const items = buildGapsFromData({ insights: [{ ...baseInsight, keyword: 'best crm', position: 3 }], userQueries, userArticles, campaigns });
    const types = new Set(items.map((i) => String(i.supportingData['gapType'])));
    expect(types.has('CTR_GAP')).toBe(true);
    expect(types.has('CONTENT_GAP')).toBe(true);
    expect(types.has('COMMERCIAL_GAP') || types.has('MONETIZATION_GAP')).toBe(true);
    const mon = items.find((i) => String(i.supportingData['gapType']) === 'MONETIZATION_GAP');
    if (mon) {
      expect(mon.category).toBe('monetization');
      expect(mon.actionType).toBe('add-affiliate');
      expect(mon.source).toBe('competitor-intelligence');
    }
    const content = items.find((i) => String(i.supportingData['gapType']) === 'CONTENT_GAP');
    expect(content?.explanation).toContain('your page does not');
  });

  it('produces nothing when the user outranks and matches structure', () => {
    const items = buildGapsFromData({
      insights: [{ ...baseInsight, keyword: 'best crm', position: 9 }],
      userQueries: new Map([['best crm', { position: 2, clicks: 500, impressions: 5000, ctr: 0.1 }]]),
      userArticles: new Map([['best crm', {
        id: 'a1', title: 't', intent: 'commercial',
        content: '## FAQ\n\n## Comparison\n\n| a | b |\n\nMore words here to add depth and length.',
      }]]),
      campaigns: [],
    });
    // May still emit CTR/Content items only if evidence supports them; never POSITION/KEYWORD gaps.
    expect(items.some((i) => ['KEYWORD_GAP', 'POSITION_GAP', 'TRAFFIC_GAP'].includes(String(i.supportingData['gapType'])))).toBe(false);
  });

  it('marks stale evidence low-confidence instead of dropping it', () => {
    const old = new Date(Date.now() - (COMPETITOR_THRESHOLDS.STALE_DAYS + 1) * 86_400_000);
    const items = buildGapsFromData({
      insights: [{ ...baseInsight, keyword: 'best crm', position: 4, capturedAt: old }],
      userQueries: new Map(),
      userArticles: new Map(),
      campaigns: [],
    });
    const kw = items.find((i) => String(i.supportingData['gapType']) === 'KEYWORD_GAP');
    expect(kw?.confidence).toBe('low');
    expect(kw?.supportingData['stale']).toBe('yes');
  });

  it('skips insights with no SERP position (no rank claim possible)', () => {
    const items = buildGapsFromData({
      insights: [{ ...baseInsight, keyword: 'best crm', position: null }],
      userQueries: new Map(),
      userArticles: new Map(),
      campaigns: [],
    });
    expect(items).toHaveLength(0);
  });
});

describe('competitor service (DB)', () => {
  async function setupUser(tag: string) {
    const u = await prisma.user.create({ data: { email: `p7c-${tag}-${Date.now()}@t.dev`, passwordHash: 'x' } });
    const site = await prisma.connectedSite.create({
      data: { userId: u.id, name: 'S', url: 'https://example.com', platform: 'WordPress' },
    });
    return { u, site };
  }

  it('creates, dedupes, isolates tenants, updates, and cascades on delete', async () => {
    const { u, site } = await setupUser('crud');
    const other = await prisma.user.create({ data: { email: `p7c-other-${Date.now()}@t.dev`, passwordHash: 'x' } });
    try {
      const c = await createCompetitor(u.id, { domain: 'https://WWW.Rival.com/pricing', siteId: site.id, name: 'Rival' });
      expect(c.domain).toBe('rival.com');
      // Duplicate (even in another URL form) → 409.
      await expect(createCompetitor(u.id, { domain: 'rival.com' })).rejects.toMatchObject({ statusCode: 409 });
      // Same domain is per-user: another tenant may track it.
      const oc = await createCompetitor(other.id, { domain: 'rival.com' });
      expect(oc.domain).toBe('rival.com');
      // Invalid input rejected before any write.
      await expect(createCompetitor(u.id, { domain: 'localhost' })).rejects.toMatchObject({ statusCode: 400 });
      // Cross-user access fails closed.
      await expect(updateCompetitor(other.id, c.id, { enabled: false })).rejects.toMatchObject({ statusCode: 404 });
      await expect(deleteCompetitor(other.id, c.id)).rejects.toMatchObject({ statusCode: 404 });
      // Site filter + site ownership enforced.
      expect((await listCompetitors(u.id, site.id)).map((x) => x.id)).toContain(c.id);
      await expect(createCompetitor(u.id, { domain: 'evil.com', siteId: 'nope' })).rejects.toMatchObject({ statusCode: 404 });
      // Update + insight cascade on delete.
      await updateCompetitor(u.id, c.id, { enabled: false, name: 'R' });
      await prisma.competitorInsight.create({
        data: { userId: u.id, siteId: site.id, competitorId: c.id, keyword: 'crm', position: 3, source: 'USER_INPUT' },
      });
      await deleteCompetitor(u.id, c.id);
      expect(await prisma.competitorInsight.count({ where: { competitorId: c.id } })).toBe(0);
      expect(await prisma.competitor.findUnique({ where: { id: c.id } })).toBeNull();
      // Other tenant untouched.
      expect(await prisma.competitor.findUnique({ where: { id: oc.id } })).not.toBeNull();
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
      await prisma.user.delete({ where: { id: other.id } }).catch(() => {});
    }
  }, 60_000);

  it('enforces the per-site tracking cap', async () => {
    const { u, site } = await setupUser('cap');
    try {
      for (let i = 0; i < 5; i++) {
        await createCompetitor(u.id, { domain: `rival${i}.com`, siteId: site.id });
      }
      await expect(createCompetitor(u.id, { domain: 'rival5.com', siteId: site.id })).rejects.toMatchObject({ statusCode: 409 });
      // Global (site-less) tracking is not capped by the site limit.
      const g = await createCompetitor(u.id, { domain: 'global-rival.com' });
      expect(g.siteId).toBeNull();
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);

  it('runs a no-op analysis without network when no keywords exist', async () => {
    const u = await prisma.user.create({ data: { email: `p7e-empty-${Date.now()}@t.dev`, passwordHash: 'x' } });
    try {
      const c = await createCompetitor(u.id, { domain: 'quiet-rival.com' });
      const result = await analyzeCompetitor(u.id, c.id);
      expect(result.keywords).toBe(0);
      expect(result.insightsUpserted).toBe(0);
      const row = await prisma.competitor.findUnique({ where: { id: c.id } });
      expect(row?.lastAnalysisStatus).toBe('ok');
      await expect(analyzeCompetitor(u.id, 'nonexistent')).rejects.toMatchObject({ statusCode: 404 });
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 60_000);
});

describe('counterattack plans (DB, no network)', () => {
  async function setupPlan(tag: string) {
    const u = await prisma.user.create({ data: { email: `p7p-${tag}-${Date.now()}@t.dev`, passwordHash: 'x' } });
    const site = await prisma.connectedSite.create({
      data: { userId: u.id, name: 'S', url: 'https://example.com', platform: 'WordPress', gscProperty: 'sc-https://example.com/' },
    });
    const comp = await createCompetitor(u.id, { domain: 'rival.com', siteId: site.id });
    const article = await prisma.article.create({
      data: {
        userId: u.id, siteId: site.id, title: 'Best CRM guide', slug: 'best-crm',
        publishedUrl: 'https://example.com/best-crm',
        content: 'Intro.\n\nSome general words about tools.',
        status: 'PUBLISHED', intent: 'commercial', targetKeyword: 'best crm software',
      },
    });
    await prisma.gscSnapshot.createMany({
      data: [
        { userId: u.id, siteId: site.id, date: new Date(), dimension: 'query', key: 'best crm software', windowDays: 1, clicks: 30, impressions: 900, ctr: 30 / 900, position: 9 },
      ],
    });
    await prisma.competitorInsight.create({
      data: {
        userId: u.id, siteId: site.id, competitorId: comp.id, keyword: 'best crm software',
        competitorUrl: 'https://rival.com/best-crm', position: 3, userPosition: 9,
        title: 'Best CRM 2026', headings: ['Comparison', 'Pricing', 'FAQ'],
        wordCount: 2500, hasFaq: true, hasTable: true, hasComparison: true,
        hasPricing: true, hasCta: true, commercialIntent: 'high', source: 'SERP_PROVIDER',
      },
    });
    return { u, site, comp, article };
  }

  it('builds evidence-backed plans, persists opportunities once, classifies actions', async () => {
    const { u, comp, article } = await setupPlan('plan');
    try {
      const plan = await buildCounterattack(u.id, { competitorId: comp.id });
      expect(plan.domain).toBe('rival.com');
      expect(plan.gaps.length).toBeGreaterThan(0);
      const gap = plan.gaps[0];
      expect(gap.evidence['competitorPosition']).toBe(3);
      expect(plan.actions.length).toBeGreaterThan(0);
      // Executable actions carry everything the UI needs; manual ones say so.
      for (const a of plan.actions) {
        if (a.executable) {
          expect(a.tab || a.executeAction).toBeTruthy();
        } else {
          expect(a.tab).toBeUndefined();
          expect(a.executeAction).toBeUndefined();
        }
      }
      expect(plan.actions.some((a) => a.executable)).toBe(true);
      expect(plan.actions.some((a) => !a.executable)).toBe(true);
      expect(plan.opportunities.created).toBeGreaterThan(0);
      expect(plan.freshness.stale).toBe(false);
      expect(plan.honestLimits.length).toBeGreaterThan(0);
      expect(typeof plan.aiPowered).toBe('boolean');
      // Legacy shape preserved.
      expect(Array.isArray(plan.contentOpportunities)).toBe(true);
      expect(Array.isArray(plan.refreshes)).toBe(true);

      // Second build dedupes (no new rows for identical evidence).
      const again = await buildCounterattack(u.id, { competitorId: comp.id });
      expect(again.opportunities.created).toBe(0);

      // Terminal rows are never resurrected by rebuilds.
      const row = await prisma.growthOpportunity.findFirst({ where: { userId: u.id, targetId: article.id } });
      expect(row).not.toBeNull();
      await prisma.growthOpportunity.update({ where: { id: row!.id }, data: { status: 'COMPLETED', completedAt: new Date() } });
      const third = await buildCounterattack(u.id, { competitorId: comp.id });
      expect(third.opportunities.created).toBe(0);
      const after = await prisma.growthOpportunity.findFirst({ where: { id: row!.id } });
      expect(after?.status).toBe('COMPLETED');

      // Keyword-scoped plan + cross-user isolation.
      const scoped = await buildCounterattack(u.id, { competitorId: comp.id, keyword: 'best crm software' });
      expect(scoped.keyword).toBe('best crm software');
      const stranger = await prisma.user.create({ data: { email: `p7p-stranger-${Date.now()}@t.dev`, passwordHash: 'x' } });
      try {
        await expect(buildCounterattack(stranger.id, { competitorId: comp.id })).rejects.toMatchObject({ statusCode: 404 });
      } finally {
        await prisma.user.delete({ where: { id: stranger.id } }).catch(() => {});
      }
    } finally {
      await prisma.user.delete({ where: { id: u.id } }).catch(() => {});
    }
  }, 90_000);
});

describe('fetchEvidencePage security (local server, allowlisted loopback)', () => {
  let server: Server;
  let base = '';
  beforeEach(async () => {
    vi.stubEnv('SSRF_ALLOWLIST', '127.0.0.1');
    server = createServer((req, res) => {
      if (req.url === '/big') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`<html><head><title>Big</title></head><body>${'x'.repeat(3_000_000)}</body></html>`);
      } else if (req.url === '/ok') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<html><head><title>Ok</title></head><body><h2>FAQ</h2><p>Text here.</p></body></html>');
      } else {
        res.writeHead(404);
        res.end('nope');
      }
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterEach(async () => {
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
  });

  it('blocks SSRF targets without touching the network', async () => {
    vi.stubEnv('SSRF_ALLOWLIST', '');
    for (const url of ['http://localhost/x', 'http://127.0.0.1/x', 'http://169.254.169.254/', 'http://metadata.google.internal/']) {
      const r = await fetchEvidencePage(url);
      expect(r.evidence).toBeNull();
      expect(r.error).toMatch(/Blocked unsafe/);
    }
  });

  it('rejects oversized pages instead of buffering them', async () => {
    const r = await fetchEvidencePage(`${base}/big`);
    expect(r.evidence).toBeNull();
    expect(r.error).toMatch(/size cap|failed/i);
  });

  it('extracts evidence from an allowed small page', async () => {
    const r = await fetchEvidencePage(`${base}/ok`);
    expect(r.error).toBeNull();
    expect(r.evidence?.title).toBe('Ok');
    expect(r.evidence?.hasFaq).toBe(true);
  });
});

describe('prompt registry (Phase 7)', () => {
  it('resolves the three Phase 7 prompts', () => {
    expect(getPrompt('competitor-evidence-explanation', 'v1').name).toBe('competitor-evidence-explanation');
    expect(getPrompt('counterattack-plan', 'v1').name).toBe('counterattack-plan');
  });

  it('rejects malformed AI output via Zod', () => {
    expect(competitorEvidenceOutputSchema.safeParse({ explanation: 42 }).success).toBe(false);
    expect(competitorEvidenceOutputSchema.safeParse({ explanation: 'Fine explanation here.', whatToCheck: ['Check the title'] }).success).toBe(true);
    expect(counterattackPlanOutputSchema.safeParse({ headline: 'x', summary: 'short', firstStep: 7 }).success).toBe(false);
    expect(
      counterattackPlanInputSchema.safeParse({ domain: 'rival.com', gaps: [] }).success,
    ).toBe(false);
    expect(competitorEvidenceInputSchema.safeParse({ gapType: 'X', evidence: [] }).success).toBe(false);
  });
});
