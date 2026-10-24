/**
 * Attribution quality — deterministic classification of every RevenueEvent.
 *
 * Levels (explicit definitions, never inferred beyond the evidence):
 *  VERIFIED     external transaction id AND article AND (link OR campaign)
 *               — the strongest chain we can observe.
 *  ATTRIBUTED   article AND (link OR campaign) linked, but no external id.
 *  PARTIAL      only part of the chain is known (e.g. campaign but no
 *               article, or external id alone).
 *  UNATTRIBUTED none of article/link/campaign/externalId is known.
 *
 * Article-level attribution is only claimed at VERIFIED or ATTRIBUTED.
 */

export type AttributionQuality = 'VERIFIED' | 'ATTRIBUTED' | 'PARTIAL' | 'UNATTRIBUTED';

export interface AttributableRef {
  externalId: string | null;
  articleId: string | null;
  linkId: string | null;
  campaignId: string | null;
}

export function classifyAttribution(ref: AttributableRef): AttributionQuality {
  const hasArticle = !!ref.articleId;
  const hasOffer = !!(ref.linkId || ref.campaignId);
  const hasExternal = !!ref.externalId;
  if (hasExternal && hasArticle && hasOffer) return 'VERIFIED';
  if (hasArticle && hasOffer) return 'ATTRIBUTED';
  if (hasExternal || hasArticle || hasOffer) return 'PARTIAL';
  return 'UNATTRIBUTED';
}

export const ATTRIBUTION_ORDER: Record<AttributionQuality, number> = {
  VERIFIED: 0,
  ATTRIBUTED: 1,
  PARTIAL: 2,
  UNATTRIBUTED: 3,
};

/** Worst (least certain) quality across a set of events. Null when empty. */
export function worstAttribution(refs: AttributableRef[]): AttributionQuality | null {
  if (refs.length === 0) return null;
  let worst: AttributionQuality = 'VERIFIED';
  for (const r of refs) {
    const q = classifyAttribution(r);
    if (ATTRIBUTION_ORDER[q] > ATTRIBUTION_ORDER[worst]) worst = q;
  }
  return worst;
}
