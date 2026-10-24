/**
 * Shared Growth Engine types.
 *
 * Single source of truth for the AI Growth & SEO Automation Platform.
 * All growth intelligence is computed from REAL project data
 * (Article, ConnectedSite, Link, AffiliateCampaign, AffiliateClick,
 * AgentActivity, GSC when connected). Nothing here fabricates metrics:
 * unavailable data is `null` and estimates are explicitly labeled.
 */

export type GrowthCategory =
  | 'seo'
  | 'content'
  | 'monetization'
  | 'competitor'
  | 'ai-visibility'
  | 'technical'
  | 'recovery';

export type GrowthPriority = 'critical' | 'high' | 'medium' | 'low';

export type GrowthEffort = 'low' | 'medium' | 'high';

export type GrowthActionType =
  | 'generate'
  | 'refresh'
  | 'optimize'
  | 'add-affiliate'
  | 'fix'
  | 'analyze'
  | 'publish'
  | 'approve'
  | 'execute'
  | 'counterattack'
  | 'close-gap';

export interface ScoreFactor {
  name: string;
  value: number;
  max: number;
}

export interface GrowthOpportunity {
  id: string;
  title: string;
  category: GrowthCategory;
  priority: GrowthPriority;
  /** 0-100 transparent impact score (see factors). Opportunity, not guarantee. */
  impact: number;
  /** high = strong data backing, low = heuristic. */
  confidence: 'high' | 'medium' | 'low';
  /** Approximate implementation difficulty. Rounded, never false precision. */
  effort: GrowthEffort;
  explanation: string;
  supportingData: Record<string, string | number | null>;
  recommendedAction: string;
  actionType: GrowthActionType;
  actionLabel: string;
  /** Deep-link target: articleId, campaignId, linkId, keyword, or URL. */
  targetId: string | null;
  targetKind: 'article' | 'campaign' | 'keyword' | 'url' | 'site' | 'link' | null;
  factors: ScoreFactor[];
  /** True when impact uses estimated ranges (revenue, traffic uplift). */
  isEstimate: boolean;
  source: 'gsc' | 'content-analysis' | 'site-crawl' | 'affiliate' | 'ai-analysis' | 'system' | 'monetization-engine' | 'revenue-engine' | 'competitor-intelligence' | 'ai-visibility';
}

export interface RevenueScoreInput {
  rankingPotential: number; // 0-100
  commercialIntent: number; // 0-100
  trafficPotential: number; // 0-100
  affiliateAvailability: number; // 0-100
  conversionPotential: number; // 0-100
  competitiveGap: number; // 0-100
  aiVisibilityOpportunity: number; // 0-100
}

export interface RevenueScoreResult {
  score: number; // 0-100
  factors: ScoreFactor[];
  /** e.g. "$250–$600/month (estimate)". Null when no basis. */
  revenueRange: string | null;
  isEstimate: boolean;
}

export interface ContentRevenueScore {
  articleId: string;
  title: string;
  seoScore: number | null;
  contentQuality: number | null;
  intentMatch: number | null;
  rankingPotential: number | null;
  aiVisibility: number | null;
  citationPotential: number | null;
  commercialIntent: number | null;
  monetizationScore: number | null;
  conversionPotential: number | null;
  total: number; // 0-100
  why: string[];
  isEstimate: boolean;
  /** Phase 6 enrichment (article-score route only; absent elsewhere). */
  revenueIntel?: {
    trendPct: number | null;
    risk: string;
    riskSignals: string[];
    topOffer: string | null;
    recoveryWarning: string | null;
    quality: string | null;
  } | null;
}

export interface MonetizationPlacement {
  placement: 'introduction' | 'paragraph' | 'comparison-table' | 'product-section' | 'cta' | 'conclusion' | 'recommendation-block';
  anchorText: string;
  reason: string;
}

export interface MonetizationOpportunity {
  articleId: string;
  articleTitle: string;
  campaignId: string | null;
  productName: string | null;
  affiliateUrl: string | null;
  relevance: number; // 0-100
  placements: MonetizationPlacement[];
  cta: string;
  why: string[];
}

export interface DecaySignal {
  articleId: string;
  title: string;
  signal: 'stale' | 'low-seo' | 'thin' | 'missing-meta' | 'unpublished-draft';
  detail: string;
  daysSinceUpdate: number | null;
  recoverySteps: string[];
}

export interface AiVisibilityAssessment {
  articleId: string | null;
  title: string;
  score: number | null; // null = not enough data
  checks: Array<{ name: string; passed: boolean; detail: string }>;
  opportunities: string[];
  isEstimate: boolean;
}

export type AutopilotLevel = 0 | 1 | 2 | 3;

export interface AutopilotPolicy {
  level: AutopilotLevel;
  allowCategories: GrowthCategory[];
  updatedAt: string | null;
}

export const AUTOPILOT_LEVEL_LABEL: Record<AutopilotLevel, string> = {
  0: 'Manual — recommend only',
  1: 'Assisted — prepare, you approve',
  2: 'Smart Autopilot — low-risk auto',
  3: 'Growth Autopilot — continuous loop',
};
