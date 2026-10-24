import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { checkUrlLength } from '@/lib/input-limits';
import { auditAiSearchSite } from '@/lib/ai-search/site-auditor';
import {
  applyAuditWorkflowToSiteResult,
  syncSiteAiSearchOpportunities,
} from '@/lib/ai-search/site-audit-opportunities';

const bodySchema = z.object({
  url: z.string().url().max(2048),
  maxPages: z.number().int().min(1).max(20).optional(),
  siteId: z.string().max(64).optional(),
});

function normalizedSiteKey(value: string): string | null {
  try {
    const parsed = new URL(value);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    return parsed.protocol + '//' + host + (parsed.port ? ':' + parsed.port : '');
  } catch {
    return null;
  }
}

async function resolveOwnedSiteId(userId: string, rootUrl: string, requestedSiteId: string | undefined): Promise<string | null> {
  if (requestedSiteId) {
    const site = await prisma.connectedSite.findFirst({
      where: { id: requestedSiteId, userId },
      select: { id: true },
    });
    return site?.id ?? null;
  }

  const key = normalizedSiteKey(rootUrl);
  if (!key) return null;

  const sites = await prisma.connectedSite.findMany({
    where: { userId, isActive: true },
    select: { id: true, url: true },
    take: 100,
  });

  return sites.find((site) => normalizedSiteKey(site.url) === key)?.id ?? null;
}

export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }

  const rate = await checkRateLimit('growth-ai-search-site-audit:' + userId, {
    ...RATE_LIMITS.auth,
    maxRequests: 3,
  });

  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, error: 'Too many site audits. Please wait before running another audit.' },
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
    return NextResponse.json({ ok: false, error: 'A valid site URL is required.' }, { status: 400 });
  }

  const sizeCheck = checkUrlLength(parsed.data.url);
  if (!sizeCheck.ok) {
    return NextResponse.json({ ok: false, error: sizeCheck.error }, { status: 413 });
  }

  try {
    const audit = await auditAiSearchSite(parsed.data.url, { maxPages: parsed.data.maxPages ?? 12 });
    const siteId = await resolveOwnedSiteId(userId, audit.root, parsed.data.siteId);
    const workflow = await syncSiteAiSearchOpportunities(userId, siteId, audit);
    const data = applyAuditWorkflowToSiteResult(audit, workflow);
    return NextResponse.json({
      ok: true,
      data: {
        ...data,
        siteId,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to audit the site.';
    return NextResponse.json({ ok: false, error: message }, { status: 422 });
  }
}