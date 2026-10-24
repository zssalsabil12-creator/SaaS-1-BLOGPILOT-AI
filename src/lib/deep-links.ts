/**
 * Dashboard deep-link contract (Phase 10 §10, §46).
 *
 * Stable query parameters for tool → product and cross-tab handoffs:
 *   /dashboard?tab=opportunities&opportunity=<id>
 *   /dashboard?tab=monetization&article=<id>
 *   /dashboard?tab=keywords&keyword=<text>
 *   /dashboard?tab=generate-article&seed=<text>
 *   /dashboard?tab=competitors&competitor=<domain>
 *   /dashboard?tab=ai-visibility&article=<id>
 *   /dashboard?tab=affiliate-campaigns&campaign=<id>
 *   /dashboard?tab=decay&article=<id>
 *
 * Rules:
 *  - Tab ids are the existing stable DashboardTab values (never renamed).
 *  - Ids are opaque strings (≤64 chars); text seeds ≤500 chars, used ONLY
 *    to prefill inputs — never executed. Every consumer re-validates
 *    ownership server-side before acting on an id.
 *  - No sensitive data (keys, credentials, PII) ever goes in these params.
 */

import type { DashboardTab } from '@/lib/store';

export const DASHBOARD_TABS = [
  'command', 'opportunities', 'ask', 'autopilot', 'keywords', 'competitors',
  'content-strategy', 'analytics', 'revenue', 'generate-article', 'content-brief',
  'calendar', 'history',
  'decay', 'ai-search-auditor', 'ai-visibility', 'monetization', 'distribute', 'link-library',
  'connected-sites', 'affiliate-campaigns', 'affiliate-credentials', 'editor', 'billing',
  'agency', 'reports', 'integrations', 'usage', 'settings',
] as const;

export type DeepLinkParams = {
  tab: DashboardTab;
  opportunity?: string;
  article?: string;
  campaign?: string;
  keyword?: string;
  competitor?: string;
  seed?: string;
};

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

function cleanId(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  return ID_RE.test(t) ? t : undefined;
}

function cleanText(v: unknown, max: number): string | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v.trim().replace(/\s+/g, ' ');
  if (t.length === 0 || t.length > max) return undefined;
  return t;
}

export function isDashboardTab(tab: string): tab is DashboardTab {
  return (DASHBOARD_TABS as readonly string[]).includes(tab);
}

/** Parse + sanitize a query string, path+query, or full URL. Never throws. */
export function parseDashboardParams(search: string): DeepLinkParams {
  let query = search;
  const qIdx = search.indexOf('?');
  if (qIdx >= 0) query = search.slice(qIdx + 1);
  const q = new URLSearchParams(query.startsWith('?') ? query : `?${query}`);
  const rawTab = q.get('tab') ?? 'command';
  const tab: DashboardTab = isDashboardTab(rawTab) ? rawTab : 'command';
  const out: DeepLinkParams = { tab };
  const opportunity = cleanId(q.get('opportunity'));
  const article = cleanId(q.get('article'));
  const campaign = cleanId(q.get('campaign'));
  const keyword = cleanText(q.get('keyword'), 200);
  const competitor = cleanText(q.get('competitor'), 253)?.toLowerCase();
  const seed = cleanText(q.get('seed'), 500);
  if (opportunity) out.opportunity = opportunity;
  if (article) out.article = article;
  if (campaign) out.campaign = campaign;
  if (keyword) out.keyword = keyword;
  if (competitor) out.competitor = competitor;
  if (seed) out.seed = seed;
  return out;
}

/**
 * Extract a DashboardTab from a dashboard path segment, if valid.
 *   /dashboard            → null (no segment)
 *   /dashboard/keywords   → 'keywords'
 *   /dashboard/garbage    → null (caller falls back to ?tab= / 'command')
 */
export function tabFromPath(pathname: string | null | undefined): DashboardTab | null {
  if (!pathname) return null;
  const prefix = '/dashboard';
  if (pathname !== prefix && !pathname.startsWith(prefix + '/')) return null;
  const rest = pathname.slice(prefix.length).replace(/^\/+|\/+$/g, '');
  if (!rest || rest.includes('/')) return null;
  return isDashboardTab(rest) ? rest : null;
}

/** Build a dashboard URL. Drops invalid values instead of encoding them. */
export function buildDashboardUrl(params: DeepLinkParams): string {
  const q = new URLSearchParams();
  q.set('tab', params.tab);
  if (params.opportunity && ID_RE.test(params.opportunity)) q.set('opportunity', params.opportunity);
  if (params.article && ID_RE.test(params.article)) q.set('article', params.article);
  if (params.campaign && ID_RE.test(params.campaign)) q.set('campaign', params.campaign);
  if (params.keyword && params.keyword.length <= 200) q.set('keyword', params.keyword);
  if (params.competitor && params.competitor.length <= 253) q.set('competitor', params.competitor);
  if (params.seed && params.seed.length <= 500) q.set('seed', params.seed);
  return `/dashboard?${q.toString()}`;
}

/**
 * Build a readable dashboard URL: /dashboard/<tab>?<params>.
 * Same validation as buildDashboardUrl; used for in-app navigation so the
 * address bar shows real paths. Inbound ?tab= links keep working via
 * parseDashboardParams (both forms are accepted when syncing).
 */
export function buildDashboardPath(params: DeepLinkParams): string {
  const q = new URLSearchParams();
  if (params.opportunity && ID_RE.test(params.opportunity)) q.set('opportunity', params.opportunity);
  if (params.article && ID_RE.test(params.article)) q.set('article', params.article);
  if (params.campaign && ID_RE.test(params.campaign)) q.set('campaign', params.campaign);
  if (params.keyword && params.keyword.length <= 200) q.set('keyword', params.keyword);
  if (params.competitor && params.competitor.length <= 253) q.set('competitor', params.competitor);
  if (params.seed && params.seed.length <= 500) q.set('seed', params.seed);
  const qs = q.toString();
  return `/dashboard/${params.tab}${qs ? `?${qs}` : ''}`;
}
