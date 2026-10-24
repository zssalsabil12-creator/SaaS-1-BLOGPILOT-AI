/**
 * GSC-history opportunity source (Phase 4, Source 5 of the detector).
 *
 * Reads STORED snapshots (never live GSC) and emits action-oriented
 * opportunities with measured evidence: ranking losses, traffic declines,
 * CTR opportunities, and quick wins — at query level, plus page-level
 * recovery items matched to workspace articles.
 *
 * Honesty rules: a key is evaluated only with ≥50% day coverage in BOTH
 * halves of the trailing 28d window; gains are skipped (action queue, not
 * analytics); every item carries its evidence in supportingData.
 */

import prisma from '@/lib/prisma';
import {
  aggregateDaily,
  compareWindows,
  classifyTrend,
  assessDecay,
  type GscMetric,
} from '@/lib/gsc-trends';
import type { GrowthOpportunity } from './types';

const WINDOW_DAYS = 28;
const HALF_DAYS = WINDOW_DAYS / 2;
const MIN_COVERAGE_PER_HALF = 7;
const MAX_ITEMS = 12;

interface SnapshotRow {
  siteId: string;
  dimension: string;
  key: string;
  date: Date;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

function splitHalves(rows: SnapshotRow[]): { cur: GscMetric; prev: GscMetric } | null {
  const sorted = [...rows].sort((a, b) => a.date.getTime() - b.date.getTime());
  const latest = sorted[sorted.length - 1].date.getTime();
  const day = 86_400_000;
  const curRows = sorted.filter((r) => latest - r.date.getTime() < HALF_DAYS * day);
  const prevRows = sorted.filter(
    (r) => latest - r.date.getTime() >= HALF_DAYS * day && latest - r.date.getTime() < WINDOW_DAYS * day,
  );
  if (curRows.length < MIN_COVERAGE_PER_HALF || prevRows.length < MIN_COVERAGE_PER_HALF) return null;
  const toMetric = (r: SnapshotRow): GscMetric => ({
    clicks: r.clicks,
    impressions: r.impressions,
    ctr: r.ctr,
    position: r.position,
  });
  return { cur: aggregateDaily(curRows.map(toMetric)), prev: aggregateDaily(prevRows.map(toMetric)) };
}

function normalizeUrl(raw: string): string {
  return raw.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '');
}

/**
 * Match a GSC page URL to a workspace article: exact publishedUrl first,
 * then site URL + slug. Returns the article id or null (targetKind 'url').
 */
export function matchPageToArticle(
  pageUrl: string,
  siteUrl: string,
  articles: Array<{ id: string; slug: string | null; publishedUrl: string | null }>,
): string | null {
  const page = normalizeUrl(pageUrl);
  const site = normalizeUrl(siteUrl);
  for (const a of articles) {
    if (a.publishedUrl && normalizeUrl(a.publishedUrl) === page) return a.id;
  }
  for (const a of articles) {
    if (!a.slug) continue;
    const slug = a.slug.toLowerCase().replace(/^\/+|\/+$/g, '');
    if (page === `${site}/${slug}` || page.endsWith(`/${slug}`)) return a.id;
  }
  return null;
}

function pct(n: number | null): string {
  return n === null ? 'n/a' : `${n >= 0 ? '+' : ''}${n.toFixed(0)}%`;
}

export async function buildHistoryOpportunities(
  userId: string,
  siteId: string | null,
): Promise<{ items: GrowthOpportunity[]; available: boolean }> {
  const sites = await prisma.connectedSite.findMany({
    where: { userId, ...(siteId ? { id: siteId } : {}), gscProperty: { not: null } },
    select: { id: true, url: true },
  });
  if (sites.length === 0) return { items: [], available: false };

  const siteIds = sites.map((s) => s.id);
  const cutoff = new Date();
  cutoff.setUTCDate(cutoff.getUTCDate() - (WINDOW_DAYS + 2));

  const rows = await prisma.gscSnapshot.findMany({
    where: { userId, siteId: { in: siteIds }, windowDays: 1, date: { gte: cutoff } },
    select: { siteId: true, dimension: true, key: true, date: true, clicks: true, impressions: true, ctr: true, position: true },
    take: 20000,
  });
  if (rows.length === 0) return { items: [], available: false };

  const articles = await prisma.article.findMany({
    where: { userId, ...(siteId ? { siteId } : {}) },
    select: { id: true, slug: true, publishedUrl: true },
    take: 500,
  });
  const siteUrlById = new Map(sites.map((s) => [s.id, s.url]));

  const byKey = new Map<string, { siteId: string; dimension: string; key: string; rows: SnapshotRow[] }>();
  for (const r of rows) {
    if (r.dimension !== 'query' && r.dimension !== 'page') continue;
    const k = `${r.siteId}|${r.dimension}|${r.key}`;
    const g = byKey.get(k) ?? { siteId: r.siteId, dimension: r.dimension, key: r.key, rows: [] };
    g.rows.push(r);
    byKey.set(k, g);
  }

  const items: GrowthOpportunity[] = [];
  for (const g of byKey.values()) {
    const halves = splitHalves(g.rows);
    if (!halves) continue;
    const cmp = compareWindows(halves.cur, halves.prev);
    const signals = classifyTrend(halves.cur, halves.prev, cmp);
    if (signals.length === 0) continue;

    const evidence: Record<string, string | number | null> = {
      positionChange: cmp.positionChange !== null ? Math.round(cmp.positionChange * 10) / 10 : null,
      clickChangePct: cmp.clicksChangePct !== null ? Math.round(cmp.clicksChangePct * 10) / 10 : null,
      impressionChangePct: cmp.impressionsChangePct !== null ? Math.round(cmp.impressionsChangePct * 10) / 10 : null,
      ctrChangePct: cmp.ctrChangePct !== null ? Math.round(cmp.ctrChangePct * 10) / 10 : null,
      dataWindow: '28d',
      source: 'Google Search Console',
    };

    if (g.dimension === 'query') {
      const loss = signals.find((s) => s.kind === 'ranking-loss' || s.kind === 'traffic-decline');
      const quick = signals.find((s) => s.kind === 'quick-win');
      const ctr = signals.find((s) => s.kind === 'ctr-opportunity');
      const picked = loss ?? quick ?? ctr;
      if (!picked) continue;
      const isLoss = picked.kind === 'ranking-loss' || picked.kind === 'traffic-decline';
      const impact = isLoss
        ? Math.min(90, 55 + Math.abs(cmp.clicksChangePct ?? 0) * 0.4 + Math.max(0, cmp.positionChange ?? 0))
        : Math.min(80, 45 + halves.cur.impressions / 200);
      items.push({
        id: `gschist:query:${g.key}`,
        title: isLoss ? `Recover ranking for “${g.key}”` : `Opportunity: “${g.key}” (${picked.kind === 'quick-win' ? 'quick win' : 'low CTR'})`,
        category: isLoss ? 'recovery' : 'seo',
        priority: 'medium', // recomputed deterministically at persist time
        impact: Math.round(impact),
        confidence: 'high',
        effort: isLoss ? 'medium' : picked.kind === 'quick-win' ? 'medium' : 'low',
        explanation: [
          picked.detail + '.',
          `Clicks ${pct(cmp.clicksChangePct)}, impressions ${pct(cmp.impressionsChangePct)}, CTR ${pct(cmp.ctrChangePct)} vs prior 14 days.`,
          isLoss ? 'Cause is not claimed — diagnose the ranking page before rewriting.' : 'Measured over the trailing 28 days of Search Console data.',
        ].join(' '),
        supportingData: { target: g.key, ...evidence },
        recommendedAction: isLoss ? 'Find the ranking page, diagnose the drop, and refresh it.' : picked.kind === 'quick-win' ? 'Create or strengthen a page targeting this query.' : 'Rewrite the title and meta description of the ranking page.',
        actionType: isLoss ? 'analyze' : picked.kind === 'quick-win' ? 'generate' : 'optimize',
        actionLabel: isLoss ? 'Diagnose drop' : picked.kind === 'quick-win' ? 'Create article' : 'Fix snippet',
        targetId: null,
        targetKind: 'keyword',
        factors: [
          { name: 'Historical trend (GSC 28d)', value: 25, max: 35 },
          { name: 'Measured demand', value: Math.min(30, Math.round(halves.cur.impressions / 100)), max: 35 },
          { name: 'Evidence strength', value: 20, max: 30 },
        ],
        isEstimate: false,
        source: 'content-analysis',
      });
    } else {
      // Page-level: recovery only on real decay; CTR fixes otherwise.
      const decay = assessDecay(halves.cur, halves.prev, cmp);
      const ctrSig = signals.find((s) => s.kind === 'ctr-opportunity');
      if (decay.decayScore < 40 && !ctrSig) continue;
      const articleId = matchPageToArticle(g.key, siteUrlById.get(g.siteId) ?? '', articles);
      const shortPath = g.key.replace(/^https?:\/\/[^/]+/, '') || '/';
      const impact = Math.min(92, 50 + decay.decayScore * 0.5);
      items.push({
        id: `gschist:page:${g.key}`,
        title: decay.decayScore >= 40 ? `Revenue recovery: ${shortPath}` : `Weak snippet CTR: ${shortPath}`,
        category: decay.decayScore >= 40 ? 'recovery' : 'seo',
        priority: 'medium',
        impact: Math.round(impact),
        confidence: decay.confidence,
        effort: 'medium',
        explanation: decay.decayScore >= 40
          ? `${decay.signals.join('. ')}. Measured over the trailing 28 days — refresh facts, offers, and intent match, then republish.`
          : `${ctrSig?.detail ?? ''}. Measured over the trailing 28 days.`,
        supportingData: { target: g.key, decayScore: decay.decayScore, ...evidence },
        recommendedAction: decay.decayScore >= 40 ? 'Refresh outdated sections and republish this page.' : 'Rewrite the title and meta description.',
        actionType: 'refresh',
        actionLabel: decay.decayScore >= 40 ? 'Recover' : 'Fix snippet',
        targetId: articleId,
        targetKind: articleId ? 'article' : 'url',
        factors: [
          { name: 'Historical trend (GSC 28d)', value: 25, max: 35 },
          { name: 'Decay depth', value: Math.round(decay.decayScore * 0.35), max: 35 },
          { name: 'Evidence strength', value: 20, max: 30 },
        ],
        isEstimate: false,
        source: 'content-analysis',
      });
    }
  }

  items.sort((a, b) => b.impact - a.impact);
  return { items: items.slice(0, MAX_ITEMS), available: true };
}
