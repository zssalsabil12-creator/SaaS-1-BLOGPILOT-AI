import { NextResponse } from 'next/server';
import { z } from 'zod';
import { auditAiSearch } from '@/lib/ai-search/auditor';
import { checkRateLimit, RATE_LIMITS, getClientIp } from '@/lib/rate-limit';
import { checkBodySize, checkUrlLength } from '@/lib/input-limits';
import { validateFetchUrl } from '@/lib/url-validator';
import { apiError } from '@/lib/api-error';

const bodySchema = z.object({
  url: z.string().url().max(2048),
  tool: z.enum([
    'geo-audit',
    'ai-citation-readiness',
    'citation-source-checker',
    'ai-crawler-checker',
    'entity-consistency',
    'ai-content-structure',
    'geo-score',
  ]),
});

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = await checkRateLimit(`free-geo-tool:${ip}`, RATE_LIMITS.publicAnalyzer);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Too many requests. Please wait a moment and try again.' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)) } },
    );
  }

  const sizeCheck = await checkBodySize(req);
  if (!sizeCheck.ok) return NextResponse.json({ ok: false, error: sizeCheck.error }, { status: 413 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON.' }, { status: 400 });
  }

  const parse = bodySchema.safeParse(body);
  if (!parse.success) {
    return NextResponse.json(
      { ok: false, error: 'Enter a valid public URL and choose a supported GEO tool.' },
      { status: 400 },
    );
  }

  const urlSize = checkUrlLength(parse.data.url);
  if (!urlSize.ok) return NextResponse.json({ ok: false, error: urlSize.error }, { status: 413 });

  const urlCheck = await validateFetchUrl(parse.data.url);
  if (!urlCheck.ok) return NextResponse.json({ ok: false, error: urlCheck.error }, { status: 400 });

  try {
    const result = await auditAiSearch(parse.data.url);
    return NextResponse.json({
      ok: true,
      tool: parse.data.tool,
      result,
    });
  } catch (err) {
    return apiError('free-tools/geo-tools', err);
  }
}
