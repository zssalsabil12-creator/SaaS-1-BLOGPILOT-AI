import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { analyzeCompetitor, MAX_KEYWORDS_PER_ANALYSIS } from '@/lib/competitors/service';

/** Strict budget: analysis fans out to SERP + page fetches per keyword. */
const ANALYZE_LIMIT = { windowMs: 60 * 60 * 1000, maxRequests: 5 };

const bodySchema = z.object({
  keywords: z.array(z.string().min(1).max(200)).max(MAX_KEYWORDS_PER_ANALYSIS).optional(),
});

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`comp-analyze:${userId}`, ANALYZE_LIMIT);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Analysis budget exhausted — at most 5 competitor analyses per hour.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } },
    );
  }
  const { id } = await params;
  let body: unknown = {};
  try {
    const text = await req.text();
    body = text.trim() ? JSON.parse(text) : {};
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
  }
  try {
    const result = await analyzeCompetitor(userId, id, { keywords: parsed.data.keywords });
    return NextResponse.json({ ok: true, data: result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Analysis failed';
    const statusCode =
      typeof err === 'object' && err !== null && 'statusCode' in err && typeof (err as { statusCode: unknown }).statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : 500;
    console.error('competitor analyze error:', err);
    return NextResponse.json({ ok: false, error: message }, { status: statusCode });
  }
}
