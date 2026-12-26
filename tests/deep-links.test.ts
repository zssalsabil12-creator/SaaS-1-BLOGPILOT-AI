import { describe, expect, it } from 'vitest';
import {
  parseDashboardParams, buildDashboardUrl, isDashboardTab, DASHBOARD_TABS,
} from '@/lib/deep-links';
import { useAppStore } from '@/lib/store';

// Phase 10 §10/§46: stable deep-link contract. Tab ids never change;
// values are sanitized; nothing sensitive is encodable.

describe('parseDashboardParams', () => {
  it('defaults to command and drops unknown tabs', () => {
    expect(parseDashboardParams('')).toEqual({ tab: 'command' });
    expect(parseDashboardParams('?tab=evil-tab').tab).toBe('command');
    expect(parseDashboardParams('?tab=opportunities').tab).toBe('opportunities');
  });

  it('accepts valid ids and text, rejects junk', () => {
    const p = parseDashboardParams('?tab=monetization&article=cm123abc_-XYZ&keyword=best+crm&seed=' + encodeURIComponent('hello world'));
    expect(p.article).toBe('cm123abc_-XYZ');
    expect(p.keyword).toBe('best crm');
    expect(p.seed).toBe('hello world');
    const bad = parseDashboardParams('?tab=ask&article=../../etc&keyword=' + 'x'.repeat(500));
    expect(bad.article).toBeUndefined();
    expect(bad.keyword).toBeUndefined();
  });

  it('normalizes competitor domains to lowercase', () => {
    expect(parseDashboardParams('?tab=competitors&competitor=Rival.COM').competitor).toBe('rival.com');
  });

  it('never throws on garbage input', () => {
    expect(() => parseDashboardParams('%%%')).not.toThrow();
    expect(() => parseDashboardParams('?tab=' + 'x'.repeat(5000))).not.toThrow();
  });
});

describe('buildDashboardUrl', () => {
  it('round-trips valid params', () => {
    const url = buildDashboardUrl({ tab: 'ai-visibility', article: 'abc123' });
    expect(url).toBe('/dashboard?tab=ai-visibility&article=abc123');
    expect(parseDashboardParams(url)).toMatchObject({ tab: 'ai-visibility', article: 'abc123' });
  });

  it('drops invalid values instead of encoding them', () => {
    const url = buildDashboardUrl({ tab: 'ask', article: 'a/b', keyword: 'ok keyword' });
    expect(url).not.toContain('article=');
    expect(url).toContain('keyword=ok+keyword');
  });
});

describe('tab registry', () => {
  it('keeps every legacy tab id stable (deep links never break)', () => {
    for (const legacy of [
      'command', 'opportunities', 'ask', 'autopilot', 'keywords', 'competitors',
      'content-strategy', 'analytics', 'revenue', 'generate-article', 'history',
      'decay', 'ai-visibility', 'monetization', 'distribute', 'link-library',
      'connected-sites', 'affiliate-campaigns', 'editor', 'billing',
    ]) {
      expect(isDashboardTab(legacy)).toBe(true);
      expect(DASHBOARD_TABS).toContain(legacy);
    }
    expect(isDashboardTab('growth-center')).toBe(false);
    expect(isDashboardTab('affiliate-credentials')).toBe(false);
    expect(DASHBOARD_TABS).not.toContain('affiliate-credentials' as never);
  });
});

describe('session restore preserves deep links (Phase 13 regression)', () => {
  it('restoreSession keeps the requested tab; login resets to command', () => {
    const store = useAppStore.getState();
    store.navigateDeep({ tab: 'billing' });
    expect(useAppStore.getState().currentDashboardTab).toBe('billing');
    // Boot-time and Billing-page profile refreshes must not clobber the active tab.
    useAppStore.getState().restoreSession({ id: 'u', email: 'e@x.dev', name: null, subscription: null });
    expect(useAppStore.getState().currentDashboardTab).toBe('billing');
    expect(useAppStore.getState().isAuthenticated).toBe(true);
    // Real logins still land on the home tab.
    useAppStore.getState().login({ id: 'u', email: 'e@x.dev', name: null, subscription: null });
    expect(useAppStore.getState().currentDashboardTab).toBe('command');
    useAppStore.getState().logout();
  });
});
