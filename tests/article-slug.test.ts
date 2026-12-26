import { describe, expect, it } from 'vitest';
import { slugifyArticleTitle } from '@/lib/articles/slug';

describe('slugifyArticleTitle', () => {
  it('preserves Arabic letters', () => {
    expect(slugifyArticleTitle('دليل تحسين محركات البحث'))
      .toBe('دليل-تحسين-محركات-البحث');
  });

  it('preserves Chinese characters', () => {
    expect(slugifyArticleTitle('指南 博客'))
      .toBe('指南-博客');
  });

  it('preserves Cyrillic letters', () => {
    expect(slugifyArticleTitle('Продвижение сайта'))
      .toBe('продвижение-сайта');
  });

  it('keeps existing ASCII slug behavior', () => {
    expect(slugifyArticleTitle('My Blog Title')).toBe('my-blog-title');
  });

  it('returns a stable fallback for titles without letters or numbers', () => {
    expect(slugifyArticleTitle('✨🚀')).toBe('article');
  });

  it('limits by Unicode code points without leaving a trailing separator', () => {
    expect(slugifyArticleTitle('ابجد هوز كلمن', 5)).toBe('ابجد-ه');
  });
});
