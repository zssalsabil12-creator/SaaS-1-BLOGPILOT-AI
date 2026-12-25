import { describe, expect, it } from 'vitest';
import { isDeployPreviewDashboardNavigation } from '@/lib/deploy-preview-access';

describe('Deploy Preview dashboard access boundary', () => {
  it.each(['GET', 'HEAD'])('allows %s for dashboard pages only', (method) => {
    expect(isDeployPreviewDashboardNavigation({
      enabled: true,
      pathname: '/dashboard',
      method,
    })).toBe(true);

    expect(isDeployPreviewDashboardNavigation({
      enabled: true,
      pathname: '/dashboard/command',
      method,
    })).toBe(true);
  });

  it('never bypasses authentication for API or non-dashboard paths', () => {
    for (const pathname of ['/api/auth/me', '/api/growth/opportunities', '/login', '/dashboard-evil']) {
      expect(isDeployPreviewDashboardNavigation({
        enabled: true,
        pathname,
        method: 'GET',
      })).toBe(false);
    }
  });

  it('never bypasses authentication for state-changing or other methods', () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
      expect(isDeployPreviewDashboardNavigation({
        enabled: true,
        pathname: '/dashboard/command',
        method,
      })).toBe(false);
    }
  });

  it('keeps the exception disabled when the preview flag is off', () => {
    expect(isDeployPreviewDashboardNavigation({
      enabled: false,
      pathname: '/dashboard',
      method: 'GET',
    })).toBe(false);
  });
});
