import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentUserId } from '@/lib/auth';
import { cacheGet, cacheSet, hashKeyParts } from '@/lib/cache';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { searchSerperAutocomplete } from '@/lib/serp';

const bodySchema = z.object({
  keyword: z.string().trim().min(2).max(200),
  country: z.string().regex(/^[A-Z]{2}$/).optional().default('US'),
  language: z.string().regex(/^[a-z]{2}$/).optional().default('en'),
});

const SUGGESTION_CACHE_TTL_SEC = 24 * 60 * 60;

export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }

  const rateLimit = await checkRateLimit(`kw-suggestions:${userId}`, RATE_LIMITS.auth);
  if (!rateLimit.allowed) {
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
    return NextResponse.json({ ok: false, error: 'Invalid input' }, { status: 400 });
  }

  const keyword = parsed.data.keyword.replace(/\s+/g, ' ').slice(0, 200);
  const { country, language } = parsed.data;
  const cacheKey = `kw-suggest:v1:${hashKeyParts(keyword.toLowerCase(), country, language)}`;

  try {
    const cached = await cacheGet<string[]>(cacheKey);
    if (cached) {
      return NextResponse.json({ ok: true, data: { keyword, suggestions: cached, fromCache: true } });
    }

    const suggestions = await searchSerperAutocomplete(keyword, 8, { country, language });
    await cacheSet(cacheKey, suggestions, SUGGESTION_CACHE_TTL_SEC);
    return NextResponse.json({ ok: true, data: { keyword, suggestions, fromCache: false } });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Keyword suggestions are unavailable. Check the server-side Serper configuration and try again.' },
      { status: 503 },
    );
  }
}
