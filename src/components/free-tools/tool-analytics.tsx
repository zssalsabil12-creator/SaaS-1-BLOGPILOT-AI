'use client';

import { useEffect } from 'react';
import { trackToolEvent } from '@/lib/free-tools/tracking';

/**
 * Fires the funnel's `tool_view` once per mount. Rendered centrally by
 * ToolSeo so every public tool page is measured without touching its
 * client code. Fire-and-forget; never affects rendering.
 */
export function ToolAnalytics({ slug }: { slug: string }) {
  useEffect(() => {
    const trackView = () => trackToolEvent(slug, 'tool_view');
    trackView();
    window.addEventListener('bp:cookie-consent-updated', trackView);
    return () => window.removeEventListener('bp:cookie-consent-updated', trackView);
  }, [slug]);
  return null;
}
