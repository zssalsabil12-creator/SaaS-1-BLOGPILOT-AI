/**
 * Monetization engine — connects content to offers.
 * Uses REAL Link + AffiliateCampaign + AffiliateClick data.
 * Never invents products, prices, commissions, or conversions.
 */

import prisma from '@/lib/prisma';
import type { MonetizationOpportunity, MonetizationPlacement } from './types';

function tokens(s: string): string[] {
  return s.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 3);
}

function relevance(articleText: string, productText: string): number {
  const a = new Set(tokens(articleText));
  const p = tokens(productText);
  if (p.length === 0 || a.size === 0) return 0;
  const hits = p.filter((t) => a.has(t)).length;
  return Math.min(100, Math.round((hits / Math.max(3, p.length)) * 100));
}

function placementsFor(score: number, hasComparison: boolean): MonetizationPlacement[] {
  const out: MonetizationPlacement[] = [];
  out.push({
    placement: 'recommendation-block',
    anchorText: 'Our top pick for most readers',
    reason: 'High-visibility block after the intro converts buyer intent without disrupting reading flow.',
  });
  if (score >= 40 || hasComparison) {
    out.push({
      placement: 'comparison-table',
      anchorText: 'Compare the top options',
      reason: 'Comparison tables earn clicks for “best / vs” queries and are AI-citation friendly.',
    });
  }
  out.push({
    placement: 'conclusion',
    anchorText: 'Check the current price',
    reason: 'Conclusion CTA captures readers who scrolled without clicking.',
  });
  return out;
}

export async function matchMonetization(userId: string, articleId?: string | null): Promise<{
  opportunities: MonetizationOpportunity[];
  trackedLinks: number;
  clicks30d: number;
}> {
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [campaigns, links, clicks30d] = await Promise.all([
    prisma.affiliateCampaign.findMany({
      where: { userId, isActive: true },
      select: { id: true, name: true, productName: true, affiliateUrl: true, network: true, commission: true },
      take: 50,
    }),
    prisma.link.findMany({
      where: { userId, affiliate: true, active: true },
      select: { id: true, url: true, targetKeyword: true, anchorText: true, campaignId: true },
      take: 200,
    }),
    prisma.affiliateClick.count({ where: { userId, createdAt: { gte: since } } }),
  ]);

  const articles = await prisma.article.findMany({
    where: { userId, ...(articleId ? { id: articleId } : {}) },
    select: { id: true, title: true, targetKeyword: true, intent: true, content: true, status: true },
    orderBy: { updatedAt: 'desc' },
    take: articleId ? 1 : 60,
  });

  const opportunities: MonetizationOpportunity[] = [];

  for (const a of articles) {
    const articleText = `${a.title} ${a.targetKeyword ?? ''} ${(a.content ?? '').slice(0, 4000)}`;
    const commercial = a.intent === 'commercial' || a.intent === 'transactional';

    for (const c of campaigns) {
      const productText = `${c.productName} ${c.name}`;
      const score = relevance(articleText, productText);
      const boosted = commercial ? Math.min(100, score + 15) : score;
      if (boosted < 25) continue;
      opportunities.push({
        articleId: a.id,
        articleTitle: a.title,
        campaignId: c.id,
        productName: c.productName,
        affiliateUrl: c.affiliateUrl,
        relevance: boosted,
        placements: placementsFor(boosted, true),
        cta: `Check ${c.productName} — current price & availability`,
        why: [
          `Keyword overlap ${boosted}/100 between article and “${c.productName}”.`,
          commercial ? 'Article intent is commercial — readers arrive ready to compare.' : 'Contextual mention fits a buyer sub-section.',
          c.network ? `Network: ${c.network}.` : 'Offer from your connected campaign.',
        ],
      });
    }

    // Links without campaign still count as placeable offers
    for (const l of links.filter((x) => !x.campaignId).slice(0, 20)) {
      const score = relevance(articleText, `${l.targetKeyword ?? ''} ${l.anchorText ?? ''}`);
      if (score < 35) continue;
      opportunities.push({
        articleId: a.id,
        articleTitle: a.title,
        campaignId: null,
        productName: l.targetKeyword || 'Related offer',
        affiliateUrl: l.url,
        relevance: score,
        placements: placementsFor(score, false),
        cta: l.anchorText || 'See the recommended option',
        why: ['Tracked affiliate link in your library matches this article’s topic.'],
      });
    }
  }

  opportunities.sort((x, y) => y.relevance - x.relevance);
  return { opportunities: opportunities.slice(0, 40), trackedLinks: links.length, clicks30d };
}
