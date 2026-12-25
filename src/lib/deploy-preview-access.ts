export type DeployPreviewNavigation = Readonly<{
  enabled: boolean;
  pathname: string;
  method: string;
}>;

/**
 * Keep the design-preview exception limited to read-only dashboard pages.
 * API endpoints and every state-changing HTTP method must use normal auth.
 */
export function isDeployPreviewDashboardNavigation({
  enabled,
  pathname,
  method,
}: DeployPreviewNavigation): boolean {
  if (!enabled || (method !== 'GET' && method !== 'HEAD')) return false;
  return pathname === '/dashboard' || pathname.startsWith('/dashboard/');
}
