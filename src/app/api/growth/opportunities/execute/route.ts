import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth';
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limit';
import { generateText, isGeminiConfigured } from '@/lib/gemini';
import { applyMetaDescription } from '@/lib/seo/meta';
import { logExecuteAction } from '@/lib/growth/opportunity-store';

/**
 * One-click SEO execution. Every action either works or returns a clear
 * manual-step response — never a fake success.
 * Supported: generate-meta, optimize-title, apply-internal-links (review),
 * affiliate-match (returns placements), refresh-brief (AI brief or template).
 * Pass `persistedId` (the GrowthOpportunity row id) to audit the outcome as
 * an EXECUTE action row (succeeded vs failed are distinguished).
 */

const bodySchema = z.object({
  opportunityId: z.string().min(1).max(160),
  persistedId: z.string().max(64).optional(),
  articleId: z.string().max(64).optional(),
  action: z.enum(['generate-meta', 'optimize-title', 'affiliate-match', 'refresh-brief', 'publish-check']),
});

export async function POST(req: Request) {
  const userId = getCurrentUserId(req);
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Authentication required' }, { status: 401 });
  }
  const rl = await checkRateLimit(`growth-exec:${userId}`, RATE_LIMITS.auth);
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
  const { articleId, action, persistedId } = parsed.data;

  const audit = (succeeded: boolean, result?: Record<string, string | number | boolean>, error?: string) =>
    logExecuteAction(userId, persistedId ?? null, succeeded, result, error);

  try {
    const article = articleId
      ? await prisma.article.findFirst({ where: { id: articleId, userId } })
      : null;
    if (articleId && !article) {
      return NextResponse.json({ ok: false, error: 'Article not found' }, { status: 404 });
    }

    if (action === 'generate-meta') {
      if (!article) return NextResponse.json({ ok: false, error: 'articleId required' }, { status: 400 });
      // Shared versioned writer (also used by the recovery workflow).
      const meta = await applyMetaDescription(userId, article.id);
      await audit(true, { action, applied: true, articleId: article.id });
      return NextResponse.json({ ok: true, data: { applied: true, excerpt: meta.excerpt, aiGenerated: meta.aiGenerated } });
    }

    if (action === 'optimize-title') {
      if (!article) return NextResponse.json({ ok: false, error: 'articleId required' }, { status: 400 });
      let suggestions: string[];
      if (isGeminiConfigured()) {
        const text = await generateText(
          `Suggest 3 improved SEO titles (each under 60 chars) for: "${article.title}". Return one per line, no numbering.`,
          300,
          { operation: 'growth_optimize_title', userId, source: 'app' },
        );
        suggestions = text.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 3);
      } else {
        suggestions = [
          `${article.title} — Complete 2026 Guide`.slice(0, 60),
          `${article.title}: Steps, Examples & Mistakes`.slice(0, 60),
          `How to ${article.title} (Proven Framework)`.slice(0, 60),
        ];
      }
      await audit(true, { action, applied: false, mode: 'suggestions' });
      return NextResponse.json({ ok: true, data: { applied: false, suggestions, note: 'Review and apply from the editor — titles are never auto-overwritten.' } });
    }

    if (action === 'affiliate-match') {
      await audit(true, { action, applied: false, mode: 'redirect' });
      return NextResponse.json({
        ok: true,
        data: { applied: false, redirect: '/dashboard?tab=monetization', note: 'Open the Monetization Engine to review matched offers and placements, then insert from the editor.' },
      });
    }

    if (action === 'refresh-brief') {
      if (!article) return NextResponse.json({ ok: false, error: 'articleId required' }, { status: 400 });
      let brief: string;
      if (isGeminiConfigured()) {
        brief = await generateText(
          `Create a refresh brief for the article "${article.title}". List: 1) sections likely outdated 2) 3 missing subtopics 3) FAQ questions to add 4) CTA improvements. Keep under 250 words.`,
          600,
          { operation: 'growth_refresh_brief', userId, source: 'app' },
        );
      } else {
        brief = `Refresh brief for "${article.title}": 1) Verify facts/dates/prices 2) Add FAQ (4-6 buyer questions) 3) Add comparison or steps section 4) Tighten intro to state the conclusion 5) Refresh CTA + affiliate offers 6) Add 2-3 internal links.`;
      }
      await audit(true, { action, applied: false, mode: 'brief', articleId: article.id });
      return NextResponse.json({ ok: true, data: { applied: false, brief, aiGenerated: isGeminiConfigured() } });
    }

    // publish-check → delegates to existing quality-gate (never bypasses it)
    await audit(true, { action, applied: false, mode: 'redirect' });
    return NextResponse.json({
      ok: true,
      data: { applied: false, redirect: '/dashboard?tab=history', note: 'Open the article and run the quality gate before publishing — publishing is always human-approved.' },
    });
  } catch (error) {
    console.error('growth execute error:', error);
    await audit(false, { action }, 'Execution failed');
    return NextResponse.json({ ok: false, error: 'Execution failed — please retry.' }, { status: 500 });
  }
}
