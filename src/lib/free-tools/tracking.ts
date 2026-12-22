/**
 * Free-tool funnel tracking (Phase 10 §28). Fire-and-forget: analytics must
 * never break the tool experience. Anonymous by design — a random journey
 * ref only, no PII, no input content.
 */

'use client';

export type ToolFunnelEvent =
  | 'tool_view'
  | 'tool_run'
  | 'result_generated'
  | 'cta_clicked'
  | 'signup_started'
  | 'signup_completed';

function hasAnalyticsConsent(): boolean {
  try {
    return localStorage.getItem('bp_cookie_consent') === 'accepted';
  } catch {
    return false;
  }
}

export function getToolRef(): string {
  if (!hasAnalyticsConsent()) return 'unknown';
  try {
    let ref = localStorage.getItem('bp_ref');
    if (!ref) {
      ref = `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem('bp_ref', ref);
    }
    return ref;
  } catch {
    return 'unknown';
  }
}

export function trackToolEvent(tool: string, event: ToolFunnelEvent): void {
  if (!hasAnalyticsConsent()) return;
  try {
    const ref = getToolRef();
    void fetch('/api/free-tools/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool, event, ref }),
      keepalive: true,
    }).catch(() => {});
  } catch { /* analytics never throws */ }
}

/** Stash a post-signup handoff for the Command Center's first-value moment. */
export function stashToolSeed(seed: { tool: string; summary: string; tab: string }): void {
  try {
    localStorage.setItem('bp_tool_seed', JSON.stringify(seed).slice(0, 2000));
  } catch { /* ignore */ }
}
