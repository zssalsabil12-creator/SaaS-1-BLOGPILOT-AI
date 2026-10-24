/**
 * Readiness block apply (Phase 8): preview → snapshot → insert → audit.
 *
 * Only extractive, verifiable insertions are executable:
 *  - add-faq:        Q&A pairs extracted from the article's own question
 *                    headings + following paragraphs. If none exist, the
 *                    call fails honestly (409) instead of inventing answers.
 *  - add-takeaways:  bullets derived from the article's own excerpt and H2
 *                    titles. Never new claims.
 * Everything else (source attribution, original research, outreach) is a
 * MANUAL checklist item surfaced by the UI — never auto-inserted.
 */

import prisma from '@/lib/prisma';
import { snapshotVersion } from '@/lib/content-versions';
import { logExecuteAction } from '@/lib/growth/opportunity-store';

export type ReadinessBlockAction = 'add-faq' | 'add-takeaways';

export interface FaqPair {
  question: string;
  answer: string;
}

function bad(message: string, statusCode = 400): Error {
  return Object.assign(new Error(message), { statusCode });
}

/** Extract Q&A pairs from existing question headings + following text. */
export function proposeFaqBlocks(content: string, max = 4): FaqPair[] {
  const paras = content.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const out: FaqPair[] = [];
  for (let i = 0; i < paras.length && out.length < max; i++) {
    const hm = paras[i].match(/^#{2,3}\s+(.*)$/);
    if (!hm) continue;
    const question = hm[1].replace(/\*\*/g, '').trim();
    if (!/^(what|why|how|when|can|does|is|are|should|which|who|do)\b/i.test(question)) continue;
    const answer = (paras[i + 1] || '').replace(/^#+\s+/, '').replace(/\s+/g, ' ').trim();
    if (answer.length < 40 || answer.length > 600 || /^#{1,6}\s/.test(paras[i + 1] || '')) continue;
    if (!out.some((p) => p.question.toLowerCase() === question.toLowerCase())) {
      out.push({ question: question.slice(0, 140), answer: answer.slice(0, 600) });
    }
  }
  return out;
}

/** Takeaway bullets from the article's own excerpt + H2 titles. */
export function proposeTakeaways(title: string, excerpt: string | null, content: string): string[] {
  const out: string[] = [];
  const firstSentence = (excerpt || '').split(/(?<=[.!?])\s/)[0]?.trim().slice(0, 200);
  if (firstSentence && firstSentence.length >= 30) out.push(firstSentence);
  for (const line of content.split('\n')) {
    const m = line.match(/^##\s+(.*)$/);
    if (!m) continue;
    const t = m[1].replace(/\*\*/g, '').trim();
    if (t && t.length <= 90 && !out.includes(t)) out.push(t);
    if (out.length >= 4) break;
  }
  return out.slice(0, 4);
}

export interface ReadinessPreview {
  markdown: string;
  placement: 'append';
  pairs: number;
}

export async function previewReadinessBlock(
  userId: string,
  articleId: string,
  action: ReadinessBlockAction,
): Promise<ReadinessPreview> {
  const article = await prisma.article.findFirst({
    where: { id: articleId, userId },
    select: { id: true, title: true, content: true, excerpt: true },
  });
  if (!article) throw bad('Article not found', 404);
  const content = article.content ?? '';

  if (action === 'add-faq') {
    const pairs = proposeFaqBlocks(content);
    if (pairs.length === 0) {
      throw bad(
        'No extractable Q&A found in this article (needs question headings followed by answer text). Draft the FAQ manually — answers will not be invented.',
        409,
      );
    }
    const markdown = ['## Frequently asked questions', '',
      ...pairs.flatMap((p) => [`### ${p.question}`, '', p.answer, '']),
    ].join('\n').trim();
    return { markdown, placement: 'append', pairs: pairs.length };
  }

  const bullets = proposeTakeaways(article.title, article.excerpt, content);
  if (bullets.length < 2) {
    throw bad('Not enough article substance (excerpt + headings) to derive takeaways — write them manually.', 409);
  }
  const markdown = ['## Key takeaways', '', ...bullets.map((b) => `- ${b}`)].join('\n');
  return { markdown, placement: 'append', pairs: bullets.length };
}

export async function applyReadinessBlock(
  userId: string,
  articleId: string,
  action: ReadinessBlockAction,
  opportunityId?: string | null,
): Promise<{ applied: true; version: number | null; articleId: string }> {
  const preview = await previewReadinessBlock(userId, articleId, action);
  const version = await snapshotVersion(userId, articleId, `before-readiness-${action}`);
  const current = await prisma.article.findFirst({ where: { id: articleId, userId }, select: { content: true } });
  const next = `${(current?.content ?? '').trim()}\n\n${preview.markdown}\n`;
  await prisma.article.update({ where: { id: articleId }, data: { content: next } });
  await logExecuteAction(userId, opportunityId ?? null, true, {
    action: `readiness-${action}`,
    articleId,
    ...(version === null ? {} : { version }),
  });
  return { applied: true, version, articleId };
}
