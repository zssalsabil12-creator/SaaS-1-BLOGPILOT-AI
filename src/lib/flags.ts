/**
 * Lightweight feature flags (Phase 11 §46). Environment-driven, no platform.
 * Additive features default on; unset vars never break local/dev.
 */

function flag(name: string, defaultOn: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined) return defaultOn;
  return raw === '1' || raw.toLowerCase() === 'true';
}

export const FLAGS = {
  /** Agency workspaces, clients, invitations, white-label, client reports. */
  get agencyMode() { return flag('AGENCY_MODE', true); },
  /** Printable client-growth reports. */
  get clientReports() { return flag('CLIENT_REPORTS', true); },
  /** Integration center page. */
  get integrationCenter() { return flag('INTEGRATION_CENTER', true); },
  /** Usage center page. */
  get usageCenter() { return flag('USAGE_CENTER', true); },
} as const;
