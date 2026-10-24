import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { checkUrlLength } from '@/lib/input-limits';
import { auditAiSearch } from '@/lib/ai-search/auditor';

const bodySchema = z.object({
  url: z.string().url().max(2048),
});

export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }

  const rate = await checkRateLimit(`growth-ai-search-audit:${userId}`, RATE_LIMITS.publicAnalyzer);
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Too many audits. Please wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil((rate.resetAt - Date.now()) / 1000)) } },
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
    return NextResponse.json({ ok: false, error: 'A valid URL is required.' }, { status: 400 });
  }

  const sizeCheck = checkUrlLength(parsed.data.url);
  if (!sizeCheck.ok) {
    return NextResponse.json({ ok: false, error: sizeCheck.error }, { status: 413 });
  }

  try {
    const result = await auditAiSearch(parsed.data.url);
    return NextResponse.json({ ok: true, data: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to audit the URL.';
    return NextResponse.json({ ok: false, error: message }, { status: 422 });
  }
}
