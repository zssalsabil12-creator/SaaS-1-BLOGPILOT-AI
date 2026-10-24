import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { answerGrowthQuestion } from '@/lib/growth/ask-and-score';

const bodySchema = z.object({
  question: z.string().min(3).max(1000),
});

export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`growth-ask:${userId}`, RATE_LIMITS.auth);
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
    const data = await answerGrowthQuestion(userId, parsed.data.question);
    return NextResponse.json({ ok: true, data: { ...data, note: 'Answers use your real workspace data. Estimates are labeled.' } });
  } catch (error) {
    console.error('growth ask error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to answer right now' }, { status: 500 });
  }
}
