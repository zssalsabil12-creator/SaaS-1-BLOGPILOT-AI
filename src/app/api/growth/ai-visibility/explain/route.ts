import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { explainReadiness, explainCitationGap, explainAuthority, planOriginalResearch } from '@/lib/ai-visibility/assist';
import { assessReadiness } from '@/lib/ai-visibility/readiness';

const bodySchema = z.object({
  kind: z.enum(['readiness', 'citation-gap', 'authority', 'research-plan']),
  articleId: z.string().max(64).optional(),
  // Opaque evidence lines for gap/authority explanations (already collected).
  title: z.string().max(300).optional(),
  evidence: z.array(z.string().max(300)).max(8).optional(),
  gapKey: z.string().max(160).optional(),
});

/**
 * Cached AI wording for AI-visibility surfaces. Deterministic pre-filtering
 * happens in assist.ts (no evidence → deterministic fallback, still gated
 * behind the same rate limit). One AI call max per request.
 */
export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`aivis-explain:${userId}`, RATE_LIMITS.auth);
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
  const { kind, articleId, title, evidence, gapKey } = parsed.data;
  try {
    if (kind === 'readiness') {
      if (!articleId) return NextResponse.json({ ok: false, error: 'articleId is required for readiness explanations' }, { status: 400 });
      const article = await prisma.article.findFirst({ where: { id: articleId, userId }, select: { id: true, title: true } });
      if (!article) return NextResponse.json({ ok: false, error: 'Article not found' }, { status: 404 });
      // Score via the deterministic engine (single source of truth).
      const full = await prisma.article.findFirst({ where: { id: articleId, userId } });
      if (!full) return NextResponse.json({ ok: false, error: 'Article not found' }, { status: 404 });
      const assessment = assessReadiness({
        title: full.title, content: full.content ?? '', excerpt: full.excerpt,
        updatedAt: full.updatedAt, targetKeyword: full.targetKeyword,
      });
      const weakest = assessment.factors.filter((f) => f.value < (f.max * 2) / 3).map((f) => f.name);
      const data = await explainReadiness({ articleId, title: full.title, score: assessment.score, weakestFactors: weakest });
      return NextResponse.json({ ok: true, data: { ...data.data, aiPowered: data.aiPowered } });
    }
    if (kind === 'citation-gap') {
      if (!title || !evidence || evidence.length === 0) {
        return NextResponse.json({ ok: false, error: 'title and at least one evidence line are required' }, { status: 400 });
      }
      const data = await explainCitationGap({ key: `${userId}:${gapKey ?? title}`, title, evidence });
      return NextResponse.json({ ok: true, data: { ...data.data, aiPowered: data.aiPowered } });
    }
    if (kind === 'authority') {
      if (!title || !evidence || evidence.length === 0) {
        return NextResponse.json({ ok: false, error: 'title and context lines are required' }, { status: 400 });
      }
      const data = await explainAuthority({ key: `${userId}:${gapKey ?? title}`, title, context: evidence });
      return NextResponse.json({ ok: true, data: { ...data.data, aiPowered: data.aiPowered } });
    }
    // research-plan
    if (!articleId) return NextResponse.json({ ok: false, error: 'articleId is required for research plans' }, { status: 400 });
    const article = await prisma.article.findFirst({ where: { id: articleId, userId }, select: { id: true, title: true, targetKeyword: true } });
    if (!article) return NextResponse.json({ ok: false, error: 'Article not found' }, { status: 404 });
    const data = await planOriginalResearch({ articleId, title: article.title, keyword: article.targetKeyword });
    return NextResponse.json({ ok: true, data: { ...data.data, aiPowered: data.aiPowered } });
  } catch (error) {
    console.error('ai-visibility explain error:', error);
    return NextResponse.json({ ok: false, error: 'Unable to generate explanation' }, { status: 500 });
  }
}
