import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { checkRateLimit } from '@/lib/rate-limit';

const querySchema = z.object({
  days: z.coerce.number().int().min(30).max(365).optional().default(90),
});

/**
 * Retention maintenance (Phase 11 §28–29). Prunes TRANSIENT analytics only:
 * ToolEvent rows older than `days` (default 90). Financial records
 * (RevenueEvent), content, GSC history, competitor evidence, and audit
 * trails are NEVER touched here.
 *
 * Gated by CRON_SECRET (same pattern as other crons) — not user-callable.
 */
export async function GET(req: Request) {
  const secret = process.env['CRON_SECRET'];
  if (!secret || secret.length < 16) {
    return NextResponse.json({ ok: false, error: 'Cron not configured' }, { status: 500 });
  }
  const auth = req.headers.get('authorization');
  if (auth !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  const rl = await checkRateLimit('maintenance-prune', { windowMs: 3_600_000, maxRequests: 5 });
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const url = new URL(req.url);
  const parsed = querySchema.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid query' }, { status: 400 });
  }
  const cutoff = new Date(Date.now() - parsed.data.days * 86_400_000);
  const deleted = await prisma.toolEvent.deleteMany({ where: { createdAt: { lt: cutoff } } });
  return NextResponse.json({
    ok: true,
    data: {
      pruned: { toolEvent: deleted.count },
      cutoff: cutoff.toISOString(),
      preserved: ['RevenueEvent', 'Article', 'GscSnapshot', 'CompetitorInsight', 'AgentActivity', 'OpportunityAction'],
    },
  });
}
