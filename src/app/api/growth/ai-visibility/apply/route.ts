import { NextResponse } from 'next/server';
import { z } from 'zod';

import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { previewReadinessBlock, applyReadinessBlock, type ReadinessBlockAction } from '@/lib/ai-visibility/apply';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';

const bodySchema = z.object({
  articleId: z.string().min(1).max(64),
  action: z.enum(['add-faq', 'add-takeaways']),
  // opportunityId links the audit row when the apply comes from a queue item.
  opportunityId: z.string().max(64).optional().nullable(),
  preview: z.boolean().optional().default(false),
});

/**
 * Reviewable readiness-block apply. Preview first, then apply: snapshot →
 * insert → audit. Only extractive blocks (built from the article's own
 * text) are executable; everything else is rejected, never invented.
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
  const rl = await checkRateLimit(`aivis-apply:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  const { articleId, action, opportunityId, preview } = parsed.data;
  try {
    if (preview) {
      const data = await previewReadinessBlock(userId, articleId, action as ReadinessBlockAction);
      return NextResponse.json({ ok: true, data: { preview: data, applied: false } });
    }
    const data = await applyReadinessBlock(userId, articleId, action as ReadinessBlockAction, opportunityId ?? null);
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
