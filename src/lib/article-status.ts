/**
 * Article status — canonical values and legacy normalization.
 *
 * Phase 2 finding: `Article.status` is a plain String in Prisma while an
 * `ArticleStatus` enum exists unused. Legacy rows contain lowercase values
 * (e.g. 'draft' — see agent-runner history), so a String → enum migration is
 * NOT safe until every row is audited and backfilled. Until then:
 *
 *  - Writes are constrained by per-route Zod enums (DRAFT/PUBLISHED/SCHEDULED).
 *  - Reads MUST go through `normalizeArticleStatus`, which folds known legacy
 *    variants to canonical form and returns null for anything unrecognized
 *    (callers treat null as ineligible/unknown — never silently coerce).
 */

/** Canonical statuses. Matches the unused Prisma `ArticleStatus` enum. */
export const ARTICLE_STATUSES = ['DRAFT', 'PUBLISHED', 'SCHEDULED'] as const;

export type ArticleStatus = (typeof ARTICLE_STATUSES)[number];

const LEGACY_ALIASES: Record<string, ArticleStatus> = {
  draft: 'DRAFT',
  published: 'PUBLISHED',
  scheduled: 'SCHEDULED',
};

/**
 * Fold a raw DB status to canonical form.
 * Returns null for unrecognized values so callers can exclude them
 * explicitly instead of misclassifying them.
 */
export function normalizeArticleStatus(raw: string | null | undefined): ArticleStatus | null {
  if (!raw) return null;
  if ((ARTICLE_STATUSES as readonly string[]).includes(raw)) return raw as ArticleStatus;
  const folded = LEGACY_ALIASES[raw.trim().toLowerCase()];
  return folded ?? null;
}

/** True when the raw value is exactly canonical (no legacy folding). */
export function isCanonicalArticleStatus(raw: string | null | undefined): raw is ArticleStatus {
  return !!raw && (ARTICLE_STATUSES as readonly string[]).includes(raw);
}
