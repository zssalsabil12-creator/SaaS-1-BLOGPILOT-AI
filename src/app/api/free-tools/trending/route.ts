import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { checkRateLimit, RATE_LIMITS, getClientIp } from '@/lib/rate-limit';
import { ALL_TOOLS } from '@/lib/free-tools/tool-registry';

const KNOWN = new Set(ALL_TOOLS.map((t) => t.slug));

/**
 * Trending tools (Phase 12 §16): top tools by real runs in the last 7 days.
 * Anonymous aggregates only — no counts exposed, ordering only. Empty when
 * there is no data yet (hub falls back to editor's picks, never fake ranks).
 */
export async function GET(req: Request) {
  const rl = await checkRateLimit(`trending:${getClientIp(req)}`, RATE_LIMITS.publicApi);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  try {
    const since = new Date(Date.now() - 7 * 86_400_000);
    const rows = await prisma.toolEvent.groupBy({
      by: ['tool'],
      where: { event: 'tool_run', createdAt: { gte: since } },
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 6,
    });
    const trending = rows
      .map((r) => r.tool)
      .filter((slug) => KNOWN.has(slug));
    return NextResponse.json({ ok: true, data: { trending } });
  } catch {
    return NextResponse.json({ ok: true, data: { trending: [] } });
  }
}
