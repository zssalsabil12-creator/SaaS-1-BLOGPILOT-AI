/**
 * Revenue-gap opportunity source (Phase 6, Source 7 of the detector).
 *
 * Emits from measured risk only (shared assessArticleRevenueRisk — identical
 * numbers to the revenue overview):
 *  - REVENUE_DECLINE            severe/moderate → recovery / refresh
 *  - TRAFFIC_UP_REVENUE_DOWN    monetizing severity → monetization / analyze
 * Keys reuse the persist identity scheme, so refresh dedupes and terminal
 * rows (COMPLETED/DISMISSED) are never resurrected by this source.
 */

import prisma from '@/lib/prisma';
import { assessArticleRevenueRisk } from '@/lib/revenue/article-risk';
import { riskPriority } from '@/lib/revenue/risk';
import { formatCents } from '@/lib/monetization/money';
import type { GrowthOpportunity } from './types';

export type RevenueGapType = 'REVENUE_DECLINE' | 'TRAFFIC_UP_REVENUE_DOWN';

const MAX_ITEMS = 8;

export async function buildRevenueGaps(
  userId: string,
  siteId: string | null,
  days = 28,
): Promise<{ items: GrowthOpportunity[]; available: boolean }> {
  const since = new Date(Date.now() - (2 * days + 2) * 86_400_000);
  const [clickArticleIds, eventArticleIds, articles, sites] = await Promise.all([
    prisma.affiliateClick.findMany({
      where: { userId, createdAt: { gte: since }, articleId: { not: null } },
      select: { articleId: true },
      take: 5000,
    }),
    prisma.revenueEvent.findMany({
      where: { userId, occurredAt: { gte: since }, articleId: { not: null } },
      select: { articleId: true },
      take: 5000,
    }),
    prisma.article.findMany({
      where: { userId, ...(siteId ? { siteId } : {}) },
      select: { id: true, title: true, publishedUrl: true, slug: true, siteId: true },
      take: 100,
    }),
    prisma.connectedSite.findMany({ where: { userId }, select: { id: true, url: true } }),
  ]);

  const candidates = new Set<string>();
  for (const c of clickArticleIds) if (c.articleId) candidates.add(c.articleId);
  for (const e of eventArticleIds) if (e.articleId) candidates.add(e.articleId);
  if (candidates.size === 0) return { items: [], available: false };

  const siteUrlById = new Map(sites.map((s) => [s.id, s.url]));
  const articleById = new Map(articles.map((a) => [a.id, a]));
  const items: GrowthOpportunity[] = [];

  for (const articleId of [...candidates].slice(0, 30)) {
    const meta = articleById.get(articleId);
    if (!meta || (siteId && meta.siteId !== siteId)) continue;
    const assessment = await assessArticleRevenueRisk(
      userId,
      articleId,
      meta,
      (meta.siteId && siteUrlById.get(meta.siteId)) || '',
      days,
    );
    const { worst } = assessment;
    if (worst.severity === 'healthy') continue;

    const isTurd = worst.severity === 'monetizing';
    const gapType: RevenueGapType = isTurd ? 'TRAFFIC_UP_REVENUE_DOWN' : 'REVENUE_DECLINE';
    const atRiskText = worst.atRisk
      ? `${formatCents(worst.atRisk.cents, worst.atRisk.currency)} at-risk (measured decline, estimate of exposure)`
      : 'exposure not quantifiable from current data';
    const priority = riskPriority(worst.severity, worst.atRisk?.cents ?? 0, assessment.verifiedMagnitudeCents);
    const impact = priority === 'A' ? 88 : priority === 'B' ? 74 : 62;

    items.push({
      id: `revgap:${isTurd ? 'turd' : 'decline'}:${articleId}`,
      title: isTurd
        ? `Traffic up, revenue down — “${meta.title.slice(0, 55)}”`
        : `Revenue recovery — “${meta.title.slice(0, 55)}”`,
      category: isTurd ? 'monetization' : 'recovery',
      priority: 'medium', // recomputed deterministically at persist time
      impact,
      confidence: assessment.currencies.length > 0 && worst.signals.length >= 2 ? 'high' : 'medium',
      effort: 'medium',
      explanation: isTurd
        ? `Traffic is growing while monetization efficiency slips. ${worst.signals.join('. ')}. Review offer quality and placement — the cause is associated, not proven.`
        : `Verified revenue is declining. ${worst.signals.join('. ')}. ${atRiskText}.`,
      supportingData: {
        target: articleId,
        gapType,
        severity: worst.severity,
        priorityBucket: priority,
        positionChange: worst.gsc?.positionChange ?? null,
        clickChangePct: worst.clicksChangePct !== null ? Math.round(worst.clicksChangePct * 10) / 10 : null,
        revenueChangePct: worst.revenueChangePct !== null ? Math.round(worst.revenueChangePct * 10) / 10 : null,
        atRiskCents: worst.atRisk?.cents ?? null,
        atRiskCurrency: worst.atRisk?.currency ?? null,
        dataWindow: `${days}d`,
        source: 'Verified revenue + GSC + clicks',
      },
      recommendedAction: isTurd
        ? 'Diagnose the monetization gap: offer, EPC calibration, CTA, and placement.'
        : 'Open the recovery brief, review the evidence, and apply the recommended changes.',
      actionType: isTurd ? 'analyze' : 'refresh',
      actionLabel: isTurd ? 'Diagnose gap' : 'Recover revenue',
      targetId: articleId,
      targetKind: 'article',
      factors: [
        { name: 'Measured revenue trend', value: 28, max: 35 },
        { name: 'Traffic corroboration', value: worst.gsc ? 22 : 10, max: 35 },
        { name: 'Evidence strength', value: 18, max: 30 },
      ],
      isEstimate: false,
      source: 'revenue-engine',
    });
  }

  items.sort((a, b) => b.impact - a.impact);
  return { items: items.slice(0, MAX_ITEMS), available: true };
}
