import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { buildContentBrief } from '@/lib/content-brief';
import { getErrorMessage } from '@/lib/catch-unknown';
import { checkTextLength } from '@/lib/input-limits';

const bodySchema = z.object({
  keyword: z.string().min(2).max(200),
  language: z.string().max(8).optional(),
});

export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }

  const rl = await checkRateLimit(`content-brief:${userId}`, { windowMs: 60_000, maxRequests: 6 });
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Brief analysis limit reached — try again in a minute.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
  }

  const keyword = parsed.data.keyword.trim();
  const sizeCheck = checkTextLength(keyword, 300);
  if (!sizeCheck.ok) {
    return NextResponse.json({ ok: false, error: sizeCheck.error }, { status: 413 });
  }

  try {
    const language = parsed.data.language && /^[a-z]{2}(-[A-Za-z]{2,4})?$/.test(parsed.data.language)
      ? parsed.data.language
      : undefined;
    const brief = await buildContentBrief(userId, keyword, language);
    return NextResponse.json({ ok: true, data: { brief } });
  } catch (error) {
    console.error('Content brief error:', error);
    return NextResponse.json(
      { ok: false, error: getErrorMessage(error, 'Could not analyze this keyword. Try again shortly.') },
      { status: 502 },
    );
  }
}
