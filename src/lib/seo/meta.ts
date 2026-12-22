/**
 * Shared meta-description writer (Phase 6 extraction).
 *
 * Previously inline in the growth execute route; extracted so the recovery
 * workflow can reuse the exact same versioned behavior. Snapshots before
 * writing (undoable), prefers AI wording with a deterministic fallback.
 */

import prisma from '@/lib/prisma';
import { generateText, isGeminiConfigured } from '@/lib/gemini';
import { snapshotVersion } from '@/lib/content-versions';

export async function applyMetaDescription(
  userId: string,
  articleId: string,
): Promise<{ excerpt: string; aiGenerated: boolean; version: number | null }> {
  const article = await prisma.article.findFirst({
    where: { id: articleId, userId },
    select: { id: true, title: true, targetKeyword: true },
  });
  if (!article) {
    throw Object.assign(new Error('Article not found'), { statusCode: 404 });
  }

  let excerpt: string;
  let aiGenerated = false;
  if (isGeminiConfigured()) {
    try {
      const text = await generateText(
        `Write a 150-160 character SEO meta description for the article titled "${article.title}". State the conclusion. No quotes.`,
        200,
        { operation: 'seo_meta_description', userId, source: 'app' },
      );
      excerpt = text.trim().slice(0, 160);
      aiGenerated = true;
    } catch {
      aiGenerated = false;
      excerpt = '';
    }
  } else {
    excerpt = '';
  }
  if (!excerpt) {
    const kw = article.targetKeyword ? ` — ${article.targetKeyword}` : '';
    excerpt = `${article.title}${kw}: practical guide with steps, examples, and current best practices.`.slice(0, 160);
  }

  const version = await snapshotVersion(userId, article.id, 'before-meta-refresh');
  const updated = await prisma.article.update({
    where: { id: article.id },
    data: { excerpt },
    select: { excerpt: true },
  });
  return { excerpt: updated.excerpt ?? excerpt, aiGenerated, version };
}
