/**
 * Safe one-click monetization apply (Phase 5).
 *
 * Every apply: ownership checks → semantic validation (relevance +
 * market) → density guard → ArticleVersion snapshot → insert →
 * governance log (+ OpportunityAction EXECUTE when linked).
 * Preview mode builds the exact markdown without writing anything.
 * Nothing is ever silently injected; undo = restore the snapshot version.
 */

import prisma from '@/lib/prisma';
import { trackedUrlFor } from '@/lib/affiliate';
import { validateFetchUrl } from '@/lib/url-validator';
import { snapshotVersion } from '@/lib/content-versions';
import { scoreCandidate } from './matching';
import {
  splitParagraphs,
  suggestPlacements,
  checkDensity,
  recommendCta,
  buildProductBox,
  buildComparisonTable,
  type PlacementKind,
} from './placements';
import { logExecuteAction } from '@/lib/growth/opportunity-store';

export type ApplyBlock = 'link' | 'product-box' | 'comparison-table' | 'cta';

export interface ApplyInput {
  articleId: string;
  campaignId?: string | null;
  linkId?: string | null;
  block: ApplyBlock;
  /** Placement kind from the suggestion list (defaults to first suggestion). */
  placementKind?: PlacementKind | null;
  /** Custom anchor (validated for length/quality). */
  anchor?: string | null;
  /** Extra campaigns for comparison tables (≥1 additional, owned + active). */
  compareCampaignIds?: string[];
  opportunityId?: string | null;
  localeCountry?: string;
}

export interface ApplyPreview {
  markdown: string;
  placementParagraph: number;
  placementKind: PlacementKind;
  anchor: string;
  trackedUrl: string;
  warnings: string[];
}

export interface ResolvedTarget {
  article: { id: string; title: string; content: string; intent: string; targetKeyword: string | null };
  campaign: {
    id: string; productName: string; name: string; network: string | null;
    commission: string | null; country: string | null; targetAudience: string | null;
  } | null;
  linkId: string;
  trackedUrl: string;
  relevance: number;
}

function bad(message: string, statusCode = 400): Error {
  return Object.assign(new Error(message), { statusCode });
}

function cleanAnchor(raw: string | null | undefined, fallback: string): string {
  const a = (raw ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!a) return fallback;
  if (/^(click here|link|buy now!+|!!!)/i.test(a)) {
    throw bad('Anchor text looks manipulative or empty — use a descriptive product CTA.');
  }
  return a;
}

/**
 * Resolve + validate everything an apply needs. Throws 4xx with specific
 * reasons; never trusts client URLs (tracked hop is rebuilt server-side).
 */
export async function resolveApplyTarget(userId: string, input: ApplyInput): Promise<ResolvedTarget> {
  const article = await prisma.article.findFirst({
    where: { id: input.articleId, userId },
    select: { id: true, title: true, content: true, intent: true, targetKeyword: true },
  });
  if (!article) throw bad('Article not found', 404);

  let campaign: ResolvedTarget['campaign'] = null;
  let linkId: string | null = input.linkId ?? null;

  if (input.campaignId) {
    const c = await prisma.affiliateCampaign.findFirst({
      where: { id: input.campaignId, userId },
      include: { links: { where: { active: true }, select: { id: true, url: true, affiliate: true }, take: 5 } },
    });
    if (!c) throw bad('Campaign not found', 404);
    if (!c.isActive) throw bad('Campaign is inactive — reactivate it first.', 409);
    if (linkId) {
      if (!c.links.some((l) => l.id === linkId)) throw bad('Link does not belong to this campaign.', 409);
    } else {
      const first = c.links.find((l) => l.affiliate);
      if (!first) throw bad('Campaign has no active tracking link.', 409);
      linkId = first.id;
    }
    campaign = {
      id: c.id, productName: c.productName, name: c.name, network: c.network,
      commission: c.commission, country: c.country, targetAudience: c.targetAudience,
    };
  } else if (linkId) {
    const l = await prisma.link.findFirst({
      where: { id: linkId, userId },
      select: { id: true, url: true, affiliate: true, active: true, anchorText: true, targetKeyword: true },
    });
    if (!l) throw bad('Link not found', 404);
    if (!l.affiliate || !l.active) throw bad('Link is not an active affiliate link.', 409);
  } else {
    throw bad('Provide campaignId or linkId.');
  }

  const link = await prisma.link.findFirst({
    where: { id: linkId as string, userId },
    select: { id: true, url: true, productInfo: true },
  });
  if (!link) throw bad('Tracking link not found', 404);

  // SSRF/security: tracked hop must be a clean http(s) URL.
  const check = await validateFetchUrl(link.url);
  if (!check.ok) throw bad(`Affiliate destination failed safety validation: ${check.error}`, 409);

  const trackedUrl = trackedUrlFor(link.id);
  const productName = campaign?.productName ?? 'Related pick';

  // Idempotency: the same tracked hop twice is never useful.
  if ((article.content ?? '').includes(trackedUrl)) {
    throw bad('This offer is already placed in the article.', 409);
  }

  // Semantic gate: the offer must actually match the article.
  const match = scoreCandidate(
    {
      title: article.title,
      targetKeyword: article.targetKeyword,
      intent: article.intent,
      contentHead: (article.content ?? '').slice(0, 4000),
    },
    {
      campaignId: campaign?.id ?? null,
      linkId: link.id,
      productName,
      campaignName: campaign?.name ?? null,
      network: campaign?.network ?? null,
      country: campaign?.country ?? null,
      targetAudience: campaign?.targetAudience ?? null,
    },
    input.localeCountry ?? 'US',
  );
  if (!match) {
    throw bad('This offer is not a strong topical match (or market) for the article — pick a closer product.', 409);
  }

  return { article, campaign, linkId: link.id, trackedUrl, relevance: match.relevance };
}

export async function previewMonetizationBlock(userId: string, input: ApplyInput): Promise<ApplyPreview> {
  const target = await resolveApplyTarget(userId, input);
  const content = target.article.content ?? '';
  const density = checkDensity(content);
  if (density.flags.length > 0) {
    throw bad(`Density guard: ${density.flags.join(' ')}`, 409);
  }

  const suggestions = suggestPlacements(content, target.campaign?.productName ?? 'Related pick', target.article.intent, target.trackedUrl);
  if (suggestions.length === 0) {
    throw bad('No clean placement found — the offer is already present in every suitable section.', 409);
  }
  const chosen = input.placementKind
    ? suggestions.find((s) => s.kind === input.placementKind) ?? null
    : suggestions[0];
  if (!chosen) throw bad('Requested placement is not available for this article.', 409);

  const cta = recommendCta(target.article.intent, target.campaign?.productName ?? target.article.targetKeyword ?? 'our top pick');
  const anchor = cleanAnchor(input.anchor, chosen.anchorText || cta.anchor);
  const warnings: string[] = [];
  if (density.totalAffiliateLinks >= 6) {
    warnings.push(`This will be placement #${density.totalAffiliateLinks + 1} — approaching the healthy maximum of 8.`);
  }

  let markdown: string;
  if (input.block === 'product-box') {
    const info = await prisma.link.findUnique({ where: { id: target.linkId }, select: { productInfo: true } });
    const pi = (info?.productInfo ?? {}) as Record<string, unknown>;
    const str = (v: unknown, max = 60) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
    markdown = buildProductBox({
      productName: target.campaign?.productName ?? 'Related pick',
      trackedUrl: target.trackedUrl,
      anchorText: anchor,
      network: target.campaign?.network,
      commissionText: target.campaign?.commission ? `Commission terms: ${target.campaign.commission}` : null,
      audience: target.campaign?.targetAudience,
      priceText: str(pi['price'], 40),
      ratingText: str(pi['rating'], 40),
    });
  } else if (input.block === 'comparison-table') {
    const extraIds = (input.compareCampaignIds ?? []).slice(0, 4);
    if (extraIds.length === 0) {
      throw bad('Comparison tables need at least one additional campaign (compareCampaignIds).', 400);
    }
    const extras = await prisma.affiliateCampaign.findMany({
      where: { id: { in: extraIds }, userId, isActive: true },
      include: { links: { where: { active: true }, select: { id: true }, take: 1 } },
    });
    if (extras.length !== extraIds.length) throw bad('One or more comparison campaigns are missing or inactive.', 409);
    const rows = [
      {
        productName: target.campaign?.productName ?? 'Related pick',
        bestFor: target.campaign?.targetAudience ?? '—',
        network: target.campaign?.network ?? '—',
        commission: target.campaign?.commission ?? '—',
        offerMarkdown: `[${anchor}](${target.trackedUrl})`,
      },
      ...extras.map((c) => {
        const lid = c.links[0]?.id;
        return {
          productName: c.productName,
          bestFor: c.targetAudience ?? '—',
          network: c.network ?? '—',
          commission: c.commission ?? '—',
          offerMarkdown: lid ? `[See ${c.productName}](${trackedUrlFor(lid)})` : '—',
        };
      }),
    ];
    markdown = buildComparisonTable(rows);
  } else {
    // 'link' and 'cta': single inline affiliate line (sponsored rel is added
    // automatically at publish time for tracked hops).
    const prefix = input.block === 'cta' ? '**CTA** — ' : '';
    markdown = `${prefix}**${anchor}:** [${target.trackedUrl}](${target.trackedUrl})`;
  }

  return {
    markdown,
    placementParagraph: chosen.afterParagraph,
    placementKind: chosen.kind,
    anchor,
    trackedUrl: target.trackedUrl,
    warnings,
  };
}

export async function applyMonetizationBlock(
  userId: string,
  input: ApplyInput,
): Promise<ApplyPreview & { applied: true; version: number | null; articleId: string }> {
  const target = await resolveApplyTarget(userId, input);
  const preview = await previewMonetizationBlock(userId, input);

  const version = await snapshotVersion(userId, target.article.id, `before-monetize-${input.block}`);

  const paras = splitParagraphs(target.article.content ?? '');
  const at = Math.max(0, Math.min(preview.placementParagraph, paras.length - 1));
  if (input.block === 'product-box' || input.block === 'comparison-table') {
    paras.splice(at + 1, 0, preview.markdown);
  } else if (at < paras.length) {
    paras[at] += `\n\n${preview.markdown}`;
  } else {
    paras.push(preview.markdown);
  }

  await prisma.article.update({
    where: { id: target.article.id },
    data: { content: paras.join('\n\n') },
  });

  await import('@/lib/agent-governance').then((g) =>
    g.logActivity({
      userId,
      agent: 'affiliate',
      action: `apply-monetization-${input.block}`,
      targetType: 'article',
      targetId: target.article.id,
      targetLabel: target.article.title,
      reason: `Offer "${target.campaign?.productName ?? target.linkId}" placed at paragraph ${at + 1} (${preview.placementKind}).`,
      afterState: { anchor: preview.anchor, block: input.block },
    }),
  );

  await logExecuteAction(userId, input.opportunityId ?? null, true, {
    action: input.block,
    articleId: target.article.id,
    ...(version === null ? {} : { version }),
  });

  return { ...preview, applied: true as const, version, articleId: target.article.id };
}
