/**
 * GSC snapshot sync service — the ONLY writer of GscSnapshot rows.
 *
 * Flow: API / cron job → syncSiteSnapshots() → existing GSC client
 * (querySearchAnalytics, getGscAccessToken) → Prisma upserts.
 * Dashboard and detectors READ snapshots; they never trigger a sync.
 *
 * Cost control: one sync = ~33 bounded GSC calls per site max
 * (site daily + top-250 query/page aggregates + per-day series for the top
 * 15 queries and top 15 pages). A 6h per-site cooldown skips repeat work
 * unless `force` is set. Retention: rows older than 120 days are pruned.
 */

import prisma from '@/lib/prisma';
import {
  getGscAccessToken,
  querySearchAnalytics,
  isoDate,
  type GscAnalyticsRow,
} from '@/lib/gsc';

export const SYNC_WINDOWS = [7, 28] as const;
export type SyncWindowDays = (typeof SYNC_WINDOWS)[number];

/** Per-site cooldown between non-forced syncs (cost control). */
export const SYNC_COOLDOWN_MS = 6 * 3_600_000;
/** Snapshot retention horizon. */
export const SNAPSHOT_RETENTION_DAYS = 120;
/** Tracked keys get a per-day series; the head of the aggregate list. */
export const TOP_TRACKED_KEYS = 15;
/** Aggregate list bound per dimension. */
const AGGREGATE_ROW_LIMIT = 250;

export interface SyncStats {
  siteId: string;
  windowDays: SyncWindowDays;
  dateRange: { startDate: string; endDate: string };
  rowsFetched: number;
  rowsInserted: number;
  rowsUpdated: number;
  rowsSkipped: number;
  pruned: number;
  skippedAsFresh: boolean;
}

export class GscSyncError extends Error {
  readonly statusCode: number;
  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = 'GscSyncError';
    this.statusCode = statusCode;
  }
}

export interface NormalizedRow {
  date: Date;
  dimension: string;
  key: string;
  windowDays: number;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

function utcDay(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function round6(n: number): number {
  return Math.round(n * 1_000_000) / 1_000_000;
}

/**
 * Validate + normalize one GSC row. Returns null for malformed rows, which
 * the caller counts as skipped — external errors never become zeros.
 */
export function normalizeSnapshotRow(
  row: GscAnalyticsRow,
  date: Date,
  dimension: string,
  key: string,
  windowDays: number,
): NormalizedRow | null {
  if (!key || typeof key !== 'string' || key.length > 2000) return null;
  const clicks = Math.floor(row.clicks);
  const impressions = Math.floor(row.impressions);
  if (!Number.isFinite(clicks) || !Number.isFinite(impressions) || clicks < 0 || impressions < 0) return null;
  if (!Number.isFinite(row.ctr) || row.ctr < 0 || row.ctr > 1) return null;
  if (!Number.isFinite(row.position) || row.position <= 0) return null;
  return {
    date,
    dimension,
    key,
    windowDays,
    clicks,
    impressions,
    ctr: round6(row.ctr),
    position: round6(row.position),
  };
}

function identityOf(n: { date: Date; dimension: string; key: string; windowDays: number }): string {
  return `${n.date.toISOString()}|${n.dimension}|${n.key}|${n.windowDays}`;
}

/**
 * Idempotent batch upsert keyed by (siteId, date, dimension, key, windowDays).
 * Returns inserted/updated/unchanged counts. Exported for tests; the sync
 * service is its only production caller.
 */
export async function upsertSnapshotRows(
  userId: string,
  siteId: string,
  rows: NormalizedRow[],
): Promise<{ inserted: number; updated: number; unchanged: number }> {
  if (rows.length === 0) return { inserted: 0, updated: 0, unchanged: 0 };
  const existing = await prisma.gscSnapshot.findMany({
    where: {
      siteId,
      OR: rows.map((n) => ({ date: n.date, dimension: n.dimension, key: n.key, windowDays: n.windowDays })),
    },
    select: { id: true, date: true, dimension: true, key: true, windowDays: true, clicks: true, impressions: true, ctr: true, position: true },
  });
  const existingByIdentity = new Map(existing.map((e) => [identityOf(e), e]));

  const toInsert: NormalizedRow[] = [];
  const toUpdate: Array<NormalizedRow & { id: string }> = [];
  let unchanged = 0;
  for (const n of rows) {
    const prev = existingByIdentity.get(identityOf(n));
    if (!prev) {
      toInsert.push(n);
    } else if (
      prev.clicks !== n.clicks ||
      prev.impressions !== n.impressions ||
      prev.ctr !== n.ctr ||
      prev.position !== n.position
    ) {
      toUpdate.push({ ...n, id: prev.id });
    } else {
      unchanged += 1; // identical re-observation: nothing to write
    }
  }

  // Bounded writes (SQLite has a variable cap; chunk conservatively).
  // No skipDuplicates: the partition above already guarantees novelty, and
  // the flag is unsupported on the SQLite provider.
  let inserted = 0;
  for (let i = 0; i < toInsert.length; i += 200) {
    const chunk = toInsert.slice(i, i + 200);
    await prisma.gscSnapshot.createMany({ data: chunk.map((n) => ({ userId, siteId, ...n })) });
    inserted += chunk.length;
  }
  for (const n of toUpdate) {
    await prisma.gscSnapshot.update({
      where: { id: n.id },
      data: { clicks: n.clicks, impressions: n.impressions, ctr: n.ctr, position: n.position },
    });
  }
  return { inserted, updated: toUpdate.length, unchanged };
}

function queryFilter(dimension: 'query' | 'page', expression: string) {
  return [{ filters: [{ dimension, operator: 'equals', expression }] }];
}

export async function syncSiteSnapshots(
  userId: string,
  siteId: string,
  opts: { windowDays?: SyncWindowDays; force?: boolean } = {},
): Promise<SyncStats> {
  const windowDays: SyncWindowDays = opts.windowDays === 7 ? 7 : 28;
  const now = new Date();

  const site = await prisma.connectedSite.findFirst({ where: { id: siteId, userId } });
  if (!site || !site.gscProperty) {
    throw new GscSyncError('Site not found or has no Search Console property bound.', 404);
  }

  if (!opts.force && site.gscLastSyncAt && now.getTime() - site.gscLastSyncAt.getTime() < SYNC_COOLDOWN_MS) {
    return {
      siteId,
      windowDays,
      dateRange: { startDate: '', endDate: '' },
      rowsFetched: 0,
      rowsInserted: 0,
      rowsUpdated: 0,
      rowsSkipped: 0,
      pruned: 0,
      skippedAsFresh: true,
    };
  }

  const access = await getGscAccessToken(userId);
  if (!access.ok) {
    const message =
      access.reason === 'needs_reconnect'
        ? 'Google connection needs Search Console permission — reconnect first.'
        : 'GSC connection required — connect your Google account first.';
    await markSiteSync(siteId, 'error', message, 0).catch(() => {});
    throw new GscSyncError(message, access.reason === 'needs_reconnect' ? 409 : 400);
  }

  // GSC lags ~2–3 days; end yesterday (same convention as buildPeriodRange).
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (windowDays - 1));
  const startDate = isoDate(start);
  const endDate = isoDate(end);

  let rowsFetched = 0;
  let rowsInserted = 0;
  let rowsUpdated = 0;
  let rowsSkipped = 0;
  const batch: NormalizedRow[] = [];

  const push = (row: GscAnalyticsRow, date: Date, dimension: string, key: string, wd: number) => {
    rowsFetched += 1;
    const n = normalizeSnapshotRow(row, date, dimension, key, wd);
    if (!n) rowsSkipped += 1;
    else batch.push(n);
  };

  try {
    // 1. Site totals per day.
    const siteDaily = await querySearchAnalytics(access.accessToken, site.gscProperty, {
      startDate,
      endDate,
      dimensions: ['date'],
      rowLimit: windowDays,
    });
    for (const r of siteDaily) {
      const day = Array.isArray(r.keys) && typeof r.keys[0] === 'string' ? r.keys[0] : endDate;
      push(r, utcDay(day), 'site', 'site', 1);
    }

    // 2–3. Top queries + pages over the window (aggregates).
    const [qAgg, pAgg] = await Promise.all([
      querySearchAnalytics(access.accessToken, site.gscProperty, {
        startDate,
        endDate,
        dimensions: ['query'],
        rowLimit: AGGREGATE_ROW_LIMIT,
      }),
      querySearchAnalytics(access.accessToken, site.gscProperty, {
        startDate,
        endDate,
        dimensions: ['page'],
        rowLimit: AGGREGATE_ROW_LIMIT,
      }),
    ]);
    const endDay = utcDay(endDate);
    for (const r of qAgg) push(r, endDay, 'query', r.keys[0] ?? '', windowDays);
    for (const r of pAgg) push(r, endDay, 'page', r.keys[0] ?? '', windowDays);

    // 4–5. Per-day series for the top tracked queries and pages.
    const topQueries = [...qAgg].sort((a, b) => b.impressions - a.impressions).slice(0, TOP_TRACKED_KEYS);
    const topPages = [...pAgg].sort((a, b) => b.impressions - a.impressions).slice(0, TOP_TRACKED_KEYS);
    for (const q of topQueries) {
      const series = await querySearchAnalytics(access.accessToken, site.gscProperty, {
        startDate,
        endDate,
        dimensions: ['date'],
        dimensionFilterGroups: queryFilter('query', q.keys[0]),
        rowLimit: windowDays,
      }).catch(() => [] as GscAnalyticsRow[]);
      for (const r of series) {
        const day = Array.isArray(r.keys) && typeof r.keys[r.keys.length - 1] === 'string'
          ? (r.keys[r.keys.length - 1] as string)
          : endDate;
        push(r, utcDay(day), 'query', q.keys[0], 1);
      }
    }
    for (const pg of topPages) {
      const series = await querySearchAnalytics(access.accessToken, site.gscProperty, {
        startDate,
        endDate,
        dimensions: ['date'],
        dimensionFilterGroups: queryFilter('page', pg.keys[0]),
        rowLimit: windowDays,
      }).catch(() => [] as GscAnalyticsRow[]);
      for (const r of series) {
        const day = Array.isArray(r.keys) && typeof r.keys[r.keys.length - 1] === 'string'
          ? (r.keys[r.keys.length - 1] as string)
          : endDate;
        push(r, utcDay(day), 'page', pg.keys[0], 1);
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message: 'Unable to refresh GSC data right now';
    await markSiteSync(siteId, 'error', message, 0).catch(() => {});
    throw err instanceof GscSyncError ? err : new GscSyncError(message, 502);
  }

  // Dedupe within the batch (same logical observation twice → keep latest).
  const byIdentity = new Map<string, NormalizedRow>();
  for (const n of batch) {
    byIdentity.set(identityOf(n), n);
  }
  const { inserted, updated, unchanged } = await upsertSnapshotRows(userId, siteId, [...byIdentity.values()]);
  rowsInserted += inserted;
  rowsUpdated += updated;
  rowsSkipped += unchanged;

  const cutoff = new Date(end);
  cutoff.setUTCDate(cutoff.getUTCDate() - SNAPSHOT_RETENTION_DAYS);
  const pruned = (await prisma.gscSnapshot.deleteMany({ where: { siteId, date: { lt: cutoff } } }).catch(() => ({ count: 0 }))).count;

  const rowCount = await prisma.gscSnapshot.count({ where: { siteId } });
  await markSiteSync(siteId, 'ok', null, rowCount);

  return {
    siteId,
    windowDays,
    dateRange: { startDate, endDate },
    rowsFetched,
    rowsInserted,
    rowsUpdated,
    rowsSkipped,
    pruned,
    skippedAsFresh: false,
  };
}

async function markSiteSync(siteId: string, status: string, error: string | null, rowCount: number): Promise<void> {
  await prisma.connectedSite.update({
    where: { id: siteId },
    data: {
      gscLastSyncAt: new Date(),
      gscLastSyncStatus: status,
      gscLastError: error,
      ...(status === 'ok' ? { gscSnapshotRows: rowCount } : {}),
    },
  });
}
