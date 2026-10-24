import { NextResponse } from 'next/server';
import { z } from 'zod';

import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { previewMonetizationBlock, applyMonetizationBlock } from '@/lib/monetization/apply';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';

const bodySchema = z.object({
  articleId: z.string().min(1).max(64),
  campaignId: z.string().max(64).optional().nullable(),
  linkId: z.string().max(64).optional().nullable(),
  block: z.enum(['link', 'product-box', 'comparison-table', 'cta']),
  placementKind: z.enum(['introduction', 'early-section', 'comparison-section', 'product-section', 'conclusion', 'cta']).optional().nullable(),
  anchor: z.string().max(80).optional().nullable(),
  compareCampaignIds: z.array(z.string().max(64)).max(4).optional(),
  opportunityId: z.string().max(64).optional().nullable(),
  localeCountry: z.string().regex(/^[A-Za-z]{2}$/).optional(),
  // preview=true builds the exact markdown without writing anything.
  preview: z.boolean().optional().default(false),
});

/**
 * Reviewable monetization apply. Preview first, then apply: snapshot →
 * insert → governance log (+ EXECUTE audit when opportunityId is passed).
 * Validation failures return specific 4xx reasons, never silent skips.
 */
export async function POST(req: Request) {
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
  // Workspace-aware mutation (manager+); tenancy resolves via the article.
  let userId: string;
  try {
    const { authorizeArticle } = await import('@/lib/agency/route-scope');
    ({ ownerId: userId } = (await authorizeArticle(req, parsed.data.articleId, 'manager')).scope);
  } catch (e) {
    const code = getErrorStatus(e) === 401 ? 401 : 403;
    return NextResponse.json({ ok: false, error: getErrorMessage(e, 'Access denied') }, { status: code });
  }
  const rl = await checkRateLimit(`mon-apply:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const { preview, ...input } = parsed.data;
  try {
    if (preview) {
      const data = await previewMonetizationBlock(userId, {
        ...input,
        localeCountry: input.localeCountry?.toUpperCase(),
      });
      return NextResponse.json({ ok: true, data: { preview: data, applied: false } });
    }
    const data = await applyMonetizationBlock(userId, {
      ...input,
      localeCountry: input.localeCountry?.toUpperCase(),
    });
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Apply failed';
    const statusCode =
      typeof err === 'object' && err !== null && 'statusCode' in err && typeof (err as { statusCode: unknown }).statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : 500;
    return NextResponse.json({ ok: false, error: message }, { status: statusCode });
  }
}
