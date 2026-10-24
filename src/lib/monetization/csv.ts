/**
 * CSV revenue import — deterministic validation (Phase 5).
 *
 * Two-phase: preview (validate everything, write nothing) then execute
 * (insert valid non-duplicates only). Every rejected row is reported with
 * reasons — invalid financial records are NEVER silently discarded.
 * All money math uses integer cents; AI is never involved.
 */

import prisma from '@/lib/prisma';
import { normalizeCurrency, parseAmountCents } from './money';

export interface CsvInputRow {
  date?: unknown;
  campaign?: unknown;
  link?: unknown;
  article?: unknown;
  externalId?: unknown;
  currency?: unknown;
  amount?: unknown;
  note?: unknown;
}

export interface ValidatedImportRow {
  index: number;
  occurredAt: Date;
  campaignId: string | null;
  linkId: string | null;
  articleId: string | null;
  externalId: string | null;
  currency: string;
  amountCents: number;
  note: string | null;
}

export interface RowIssue {
  index: number;
  errors: string[];
}

export interface ImportPreview {
  total: number;
  valid: ValidatedImportRow[];
  invalid: RowIssue[];
  duplicates: Array<{ index: number; externalId: string }>;
}

const MAX_ROWS = 500;
const MAX_AMOUNT_CENTS = 10_000_000_000; // $100M sanity cap per row

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : v === null || v === undefined ? '' : String(v).trim();
}

function parseDate(raw: unknown): Date | null {
  const s = str(raw);
  if (!s) return null;
  // Accept YYYY-MM-DD (interpreted UTC) or full ISO datetimes.
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00.000Z`) : new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  if (d.getTime() > Date.now() + 86_400_000) return null; // no future revenue
  if (d.getTime() < new Date('2000-01-01T00:00:00Z').getTime()) return null;
  return d;
}

/**
 * Resolve free-text references to owned ids. Campaign: id or exact
 * productName (must match exactly one). Link: id or exact URL. Article: id
 * or exact slug. Anything ambiguous or foreign → invalid with reason.
 */
async function resolveRefs(
  userId: string,
  row: CsvInputRow,
): Promise<{ campaignId: string | null; linkId: string | null; articleId: string | null; errors: string[] }> {
  const errors: string[] = [];
  let campaignId: string | null = null;
  let linkId: string | null = null;
  let articleId: string | null = null;

  const camp = str(row.campaign);
  if (camp) {
    const byId = await prisma.affiliateCampaign.findFirst({ where: { id: camp, userId }, select: { id: true } });
    if (byId) {
      campaignId = byId.id;
    } else {
      const byName = await prisma.affiliateCampaign.findMany({
        where: { userId, productName: camp },
        select: { id: true },
        take: 2,
      });
      if (byName.length === 1) campaignId = byName[0].id;
      else errors.push(byName.length === 0 ? `unknown campaign "${camp}"` : `ambiguous campaign "${camp}" — use the campaign id`);
    }
  }

  const lnk = str(row.link);
  if (lnk) {
    const byId = await prisma.link.findFirst({ where: { id: lnk, userId }, select: { id: true } });
    if (byId) {
      linkId = byId.id;
    } else {
      const byUrl = await prisma.link.findFirst({ where: { userId, url: lnk }, select: { id: true } });
      if (byUrl) linkId = byUrl.id;
      else errors.push(`unknown link "${lnk}"`);
    }
  }

  const art = str(row.article);
  if (art) {
    const byId = await prisma.article.findFirst({ where: { id: art, userId }, select: { id: true } });
    if (byId) {
      articleId = byId.id;
    } else {
      const bySlug = await prisma.article.findFirst({ where: { userId, slug: art }, select: { id: true } });
      if (bySlug) articleId = bySlug.id;
      else errors.push(`unknown article "${art}"`);
    }
  }

  return { campaignId, linkId, articleId, errors };
}

export async function previewRevenueImport(userId: string, rows: CsvInputRow[]): Promise<ImportPreview> {
  const valid: ValidatedImportRow[] = [];
  const invalid: RowIssue[] = [];
  const duplicates: Array<{ index: number; externalId: string }> = [];
  const seenExternal = new Set<string>();

  const batch = rows.slice(0, MAX_ROWS);
  const truncated = rows.length > MAX_ROWS;

  for (let i = 0; i < batch.length; i++) {
    const row = batch[i];
    const errors: string[] = [];

    const occurredAt = parseDate(row.date);
    if (!occurredAt) errors.push('invalid or future date (use YYYY-MM-DD)');

    const currency = normalizeCurrency(row.currency);
    if (!currency) errors.push('invalid currency (ISO 4217, e.g. USD)');

    const amountCents = parseAmountCents(row.amount);
    if (amountCents === null) errors.push('invalid amount (positive number, max 2 decimals)');
    else if (amountCents > MAX_AMOUNT_CENTS) errors.push('amount exceeds sanity cap');

    const externalId = str(row.externalId).slice(0, 200) || null;
    const refs = await resolveRefs(userId, row);
    errors.push(...refs.errors);

    if (!refs.campaignId && !refs.linkId && !refs.articleId) {
      errors.push('row must reference at least one owned campaign, link, or article');
    }

    if (errors.length > 0) {
      invalid.push({ index: i, errors });
      continue;
    }

    // Duplicate identity = (userId, csv-import, externalId), in-batch or stored.
    if (externalId) {
      const batchKey = `csv-import|${externalId}`;
      const stored = await prisma.revenueEvent.findFirst({
        where: { userId, source: 'csv-import', externalId },
        select: { id: true },
      });
      if (seenExternal.has(batchKey) || stored) {
        duplicates.push({ index: i, externalId });
        continue;
      }
      seenExternal.add(batchKey);
    }

    valid.push({
      index: i,
      occurredAt: occurredAt as Date,
      campaignId: refs.campaignId,
      linkId: refs.linkId,
      articleId: refs.articleId,
      externalId,
      currency: currency as string,
      amountCents: amountCents as number,
      note: str(row.note).slice(0, 500) || null,
    });
  }

  if (truncated) {
    invalid.push({ index: MAX_ROWS, errors: [`only the first ${MAX_ROWS} rows are processed per import`] });
  }

  return { total: rows.length, valid, invalid, duplicates };
}

export async function executeRevenueImport(
  userId: string,
  rows: CsvInputRow[],
): Promise<ImportPreview & { imported: number }> {
  // Re-validate at execute time (never trust a stale preview).
  const preview = await previewRevenueImport(userId, rows);
  let imported = 0;
  const reraced: Array<{ index: number; externalId: string }> = [];
  for (let i = 0; i < preview.valid.length; i += 200) {
    const chunk = preview.valid.slice(i, i + 200);
    try {
      const res = await prisma.revenueEvent.createMany({
        data: chunk.map((v) => ({
          userId,
          campaignId: v.campaignId,
          linkId: v.linkId,
          articleId: v.articleId,
          occurredAt: v.occurredAt,
          currency: v.currency,
          amountCents: v.amountCents,
          source: 'csv-import',
          externalId: v.externalId,
          note: v.note,
        })),
      });
      imported += res.count;
    } catch (err) {
      // Concurrent import raced us on the unique identity: fall back to
      // row-by-row so genuine rows still land and conflicts are reported.
      if ((err as { code?: string })?.code !== 'P2002') throw err;
      for (const v of chunk) {
        try {
          await prisma.revenueEvent.create({
            data: {
              userId,
              campaignId: v.campaignId,
              linkId: v.linkId,
              articleId: v.articleId,
              occurredAt: v.occurredAt,
              currency: v.currency,
              amountCents: v.amountCents,
              source: 'csv-import',
              externalId: v.externalId,
              note: v.note,
            },
          });
          imported += 1;
        } catch (rowErr) {
          if ((rowErr as { code?: string })?.code === 'P2002' && v.externalId) {
            reraced.push({ index: v.index, externalId: v.externalId });
          } else {
            throw rowErr;
          }
        }
      }
    }
  }
  return { ...preview, duplicates: [...preview.duplicates, ...reraced], imported };
}
