import { NextResponse } from 'next/server';
import { z } from 'zod';
import { suggestLinksForArticle } from '../../../../lib/linkLibrary';
import { getCurrentUserId } from '../../../../lib/auth';
import { apiError } from '@/lib/api-error';
import { checkRateLimit, RATE_LIMITS, getClientIp } from '@/lib/rate-limit';
import { checkTextLength } from '@/lib/input-limits';
import { buildManualLinkSuggestions, detectLinkSearchIntent, extractLinkTopics } from '@/lib/free-tools/internal-link-finder';
const bodySchema = z.object({
  text: z.string().min(10).max(50000),
  keywords: z.array(z.string().min(1).max(100)).min(1).max(10).optional(),
  manualLinks: z.array(
    z.string().url().max(2048).refine((value) => {
      try { return ['http:', 'https:'].includes(new URL(value).protocol); }
      catch { return false; }
    })
  ).max(30).optional(),
});

export async function POST(req: Request) {
  // Public endpoint — throttle per IP before any outbound work.
  const ip = getClientIp(req);
  const rl = await checkRateLimit(`free-tool:${ip}`, RATE_LIMITS.publicApi);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Too many requests. Please wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } },
    );
  }
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const parse = bodySchema.safeParse(body);
  if (!parse.success) {
    return NextResponse.json(
      { error: 'Invalid input', details: parse.error.flatten() },
      { status: 400 }
    );
  }

  const textSizeCheck = checkTextLength(parse.data.text);
  if (!textSizeCheck.ok) {
    return NextResponse.json({ ok: false, error: textSizeCheck.error }, { status: 413 });
  }

  const userId = getCurrentUserId(req);
  const { text, keywords, manualLinks } = parse.data;
  const topics = extractLinkTopics(text, keywords);
  const intent = detectLinkSearchIntent(text);

  try {
    const librarySuggestions = userId
      ? await suggestLinksForArticle({
          query: text.slice(0, 200),
          searchIntent: intent,
          topics,
          topResultsUrls: [],
          userId,
        })
      : [];
    const manualSuggestions = buildManualLinkSuggestions(manualLinks, topics, intent);
    const suggestions = [...librarySuggestions, ...manualSuggestions].slice(0, 10);

    return NextResponse.json({
      ok: true,
      results: {
        suggestions,
        detectedTopics: topics.slice(0, 10),
        searchIntent: intent,
        totalLinksInLibrary: librarySuggestions.length,
      },
    });
  } catch (err) {
    return apiError('free-tools/internal-link-finder', err);
  }
}
