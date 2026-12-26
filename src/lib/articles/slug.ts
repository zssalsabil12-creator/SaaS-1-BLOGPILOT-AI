/**
 * Create readable, stable article slugs while retaining letters and numbers
 * from Arabic, CJK, Cyrillic, and other Unicode writing systems.
 */
export function slugifyArticleTitle(title: string, maxLength = 200): string {
  const normalized = title.normalize('NFKC').trim().toLowerCase();
  const slug = normalized
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  const limit = Number.isFinite(maxLength) ? Math.max(1, Math.floor(maxLength)) : 200;
  const bounded = Array.from(slug).slice(0, limit).join('').replace(/-+$/g, '');
  return bounded || 'article';
}
