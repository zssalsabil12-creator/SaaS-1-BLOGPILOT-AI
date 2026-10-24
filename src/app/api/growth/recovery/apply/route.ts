import { NextResponse } from 'next/server';
import { z } from 'zod';

import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { applyRecoveryActions } from '@/lib/recovery/apply';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';

const itemSchema = z.object({
  action: z.enum(['REFRESH_CONTENT', 'IMPROVE_TITLE', 'IMPROVE_CTA', 'REVIEW_AFFILIATE_OFFER', 'IMPROVE_INTERNAL_LINKS', 'UPDATE_COMPARISON', 'UPDATE_METADATA']),
  block: z.enum(['link', 'product-box', 'comparison-table', 'cta']).optional(),
  campaignId: z.string().max(64).optional(),
  compareCampaignIds: z.array(z.string().max(64)).max(4).optional(),
  anchor: z.string().max(80).optional(),
  placementKind: z.enum(['introduction', 'early-section', 'comparison-section', 'product-section', 'conclusion', 'cta']).optional(),
});

const bodySchema = z.object({
  opportunityId: z.string().min(1).max(64).optional().nullable(),
  articleId: z.string().min(1).max(64),
  items: z.array(itemSchema).min(1).max(5),
});

/**
 * Executes the executable subset of a recovery brief (versioned writes),
 * returns manual items as an explicit checklist. Partial failures are
 * reported per item — never hidden. Articles are never touched without
 * snapshots; the opportunity moves to IN_PROGRESS with recovery metadata
 * in its EXECUTE audit row for later measurement.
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
  const rl = await checkRateLimit(`recovery-apply:${userId}`, RATE_LIMITS.auth);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }
  try {
    const data = await applyRecoveryActions(userId, parsed.data.opportunityId ?? null, parsed.data.articleId, parsed.data.items);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Recovery apply failed';
    const statusCode =
      typeof err === 'object' && err !== null && 'statusCode' in err && typeof (err as { statusCode: unknown }).statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : 500;
    return NextResponse.json({ ok: false, error: message }, { status: statusCode });
  }
}
