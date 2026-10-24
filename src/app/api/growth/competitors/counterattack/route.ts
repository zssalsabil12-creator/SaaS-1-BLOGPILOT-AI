import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { buildCounterattack } from '@/lib/competitors/counterattack';
import { analyzeCompetitor } from '@/lib/competitors/service';
import { normalizeDomain } from '@/lib/competitors/normalize';
import { createCompetitor } from '@/lib/competitors/service';
import prisma from '@/lib/prisma';

const bodySchema = z.object({
  competitor: z.string().min(3).max(253),
});

/**
 * Legacy entry point (domain string, no tracked competitor required).
 * Now backed by the evidence engine: resolves-or-tracks the domain,
 * collects bounded evidence, and returns the legacy plan shape extended
 * with gaps, actions, freshness, and persisted-opportunity counts.
 */
export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`growth-counter:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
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
    // One-shot flow: track (if new) → collect bounded evidence once → plan.
    // Heavy lifting is cached, so repeat calls stay cheap.
    const domain = normalizeDomain(parsed.data.competitor.trim());
    if (!domain) {
      return NextResponse.json({ ok: false, error: 'Enter a valid public website domain.' }, { status: 400 });
    }
    let competitor = await prisma.competitor.findUnique({ where: { userId_domain: { userId, domain } } });
    if (!competitor) {
      const created = await createCompetitor(userId, { domain });
      competitor = await prisma.competitor.findUnique({ where: { id: created.id } });
    }
    if (!competitor) {
      return NextResponse.json({ ok: false, error: 'Unable to track competitor' }, { status: 500 });
    }
    const existing = await prisma.competitorInsight.count({ where: { userId, competitorId: competitor.id } });
    if (existing === 0) {
      await analyzeCompetitor(userId, competitor.id);
    }
    const plan = await buildCounterattack(userId, { competitorId: competitor.id });
    return NextResponse.json({ ok: true, data: plan });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to build counterattack plan';
    const statusCode =
      typeof error === 'object' && error !== null && 'statusCode' in error && typeof (error as { statusCode: unknown }).statusCode === 'number'
        ? (error as { statusCode: number }).statusCode
        : 500;
    console.error('counterattack error:', error);
    return NextResponse.json({ ok: false, error: message }, { status: statusCode });
  }
}
