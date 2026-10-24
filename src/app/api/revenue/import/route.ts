import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { checkBodySize } from '@/lib/input-limits';
import { previewRevenueImport, executeRevenueImport } from '@/lib/monetization/csv';
import { sumByCurrency, formatCents } from '@/lib/monetization/money';

/**
 * Revenue import (CSV parsed client-side, validated + stored server-side).
 * POST { rows, preview: true }  → validate everything, write nothing.
 * POST { rows, preview: false } → re-validate, insert valid non-duplicates.
 * GET → recent verified events + per-currency totals (tenant-scoped).
 */

const IMPORT_BUDGET = { windowMs: 3_600_000, maxRequests: 10 };

const rowSchema = z.object({
  date: z.unknown().optional(),
  campaign: z.unknown().optional(),
  link: z.unknown().optional(),
  article: z.unknown().optional(),
  externalId: z.unknown().optional(),
  currency: z.unknown().optional(),
  amount: z.unknown().optional(),
  note: z.unknown().optional(),
});

const bodySchema = z.object({
  rows: z.array(rowSchema).min(1).max(500),
  preview: z.boolean().optional().default(true),
});

export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const sizeCheck = await checkBodySize(req);
  if (!sizeCheck.ok) {
    return NextResponse.json({ ok: false, error: sizeCheck.error }, { status: 413 });
  }
  const rl = await checkRateLimit(`rev-import:${userId}`, IMPORT_BUDGET);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Import budget exhausted — at most 10 imports per hour.' }, { status: 429 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
  }
  try {
    if (parsed.data.preview) {
      const preview = await previewRevenueImport(userId, parsed.data.rows);
      return NextResponse.json({ ok: true, data: { preview, imported: 0 } });
    }
    const result = await executeRevenueImport(userId, parsed.data.rows);
    return NextResponse.json({ ok: true, data: result });
  } catch (error) {
    console.error('revenue import error:', error);
    return NextResponse.json({ ok: false, error: 'Revenue import failed — no partial writes were kept.' }, { status: 500 });
  }
}

export async function GET(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const url = new URL(req.url);
  const limit = Math.max(1, Math.min(100, Number(url.searchParams.get('limit') || 50)));
  const [events, total] = await Promise.all([
    prisma.revenueEvent.findMany({
      where: { userId },
      orderBy: { occurredAt: 'desc' },
      take: limit,
      select: {
        id: true, occurredAt: true, currency: true, amountCents: true, source: true,
        externalId: true, note: true,
        campaign: { select: { id: true, productName: true } },
        article: { select: { id: true, title: true } },
      },
    }),
    prisma.revenueEvent.findMany({ where: { userId }, select: { currency: true, amountCents: true } }),
  ]);
  return NextResponse.json({
    ok: true,
    data: {
      events: events.map((e) => ({
        ...e,
        occurredAt: e.occurredAt.toISOString(),
        formatted: formatCents(e.amountCents, e.currency),
      })),
      totals: sumByCurrency(total).map((t) => ({ ...t, formatted: formatCents(t.totalCents, t.currency) })),
    },
  });
}
