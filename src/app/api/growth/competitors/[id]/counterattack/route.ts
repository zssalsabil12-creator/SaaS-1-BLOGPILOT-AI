import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { buildCounterattack } from '@/lib/competitors/counterattack';
import { analyzeCompetitor, MAX_KEYWORDS_PER_ANALYSIS } from '@/lib/competitors/service';

const getQuery = z.object({
  keyword: z.string().min(1).max(200).optional(),
});

const postBody = z.object({
  keyword: z.string().min(1).max(200).optional(),
  // refresh=true re-collects fresh evidence first (bounded, rate-limited).
  refresh: z.boolean().optional().default(false),
  keywords: z.array(z.string().min(1).max(200)).max(MAX_KEYWORDS_PER_ANALYSIS).optional(),
});

const REFRESH_LIMIT = { windowMs: 60 * 60 * 1000, maxRequests: 5 };

function routeError(err: unknown, fallback: string) {
  const message = err instanceof Error ? err.message : fallback;
  const statusCode =
    typeof err === 'object' && err !== null && 'statusCode' in err && typeof (err as { statusCode: unknown }).statusCode === 'number'
      ? (err as { statusCode: number }).statusCode
      : 500;
  return NextResponse.json({ ok: false, error: message }, { status: statusCode });
}

/** Cheap plan from stored evidence (no refetch). Honest about staleness. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`comp-plan:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const { id } = await params;
  const url = new URL(req.url);
  const parsed = getQuery.safeParse(Object.fromEntries(url.searchParams.entries()));
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid query' }, { status: 400 });
  }
  try {
    const plan = await buildCounterattack(userId, { competitorId: id, keyword: parsed.data.keyword });
    return NextResponse.json({ ok: true, data: plan });
  } catch (err) {
    console.error('counterattack plan error:', err);
    return routeError(err, 'Unable to build counterattack plan');
  }
}

/** Fresh plan: optionally re-collect evidence first, then plan + persist. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const { id } = await params;
  let body: unknown = {};
  try {
    const text = await req.text();
    body = text.trim() ? JSON.parse(text) : {};
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }
  const parsed = postBody.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
  }
  const bucket = parsed.data.refresh ? `comp-refresh:${userId}` : `comp-plan:${userId}`;
  const rl = await checkRateLimit(bucket, parsed.data.refresh ? REFRESH_LIMIT : RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: parsed.data.refresh ? 'Refresh budget exhausted — at most 5 per hour.' : 'Too many requests' },
      { status: 429 },
    );
  }
  try {
    if (parsed.data.refresh) {
      const keywords = parsed.data.keyword ? [parsed.data.keyword] : parsed.data.keywords;
      await analyzeCompetitor(userId, id, keywords ? { keywords } : undefined);
    }
    const plan = await buildCounterattack(userId, { competitorId: id, keyword: parsed.data.keyword });
    return NextResponse.json({ ok: true, data: plan });
  } catch (err) {
    console.error('counterattack refresh error:', err);
    return routeError(err, 'Unable to build counterattack plan');
  }
}
