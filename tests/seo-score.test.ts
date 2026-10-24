import { describe, expect, it } from 'vitest';
import { computeSeoScore } from '@/lib/seo-score';

function para(n = 200): string {
  return Array.from({ length: n }, (_, i) => `token${i % 97}`).join(' ');
}

function strongContent(): string {
  return [
    '## Introduction',
    `This introduction covers the seo topic with the seo keyword stated up front to satisfy placement checks. ${para(120)}`,
    '## Main Body',
    '### Keyword Research Section',
    `Detailed discussion of the seo ranking factors and full on-page seo optimization strategy walkthrough. ${para(200)}`,
    '### Technical SEO Section',
    'Crawling, indexing and rendering all get covered here with repeated seo mentions for a natural density. ' + para(200),
    '## Practical Tips',
    '### Content Checklist',
    '- Optimize the seo title\n- Write a meta description seo summary\n- Use internal links',
    `Checklists keep the article scannable and the seo guidance actionable. ${para(200)}`,
    '## FAQ',
    `[Internal link](/free-tools), [Source one](https://example.com/a), [Source two](https://example.com/b). ${para(200)}`,
    '## Conclusion',
    `To wrap up, continuous seo measurement is the core of the practice, so keep refining the seo each month. ${para(150)}`,
  ].join('\n\n');
}

describe('computeSeoScore', () => {
  it('scores a strong article highly', () => {
    const result = computeSeoScore({
      title: 'The Complete Guide to On-Page SEO for Modern Websites',
      targetKeyword: 'seo',
      excerpt:
        'A hands-on guide to on-page SEO covering keyword research, technical factors and content density with a working methodology.',
      content: strongContent(),
    });
    expect(result.score).toBeGreaterThanOrEqual(88);
    expect(result.score).toBeLessThanOrEqual(100);
  });

  it('never exceeds the 0-100 range for empty input', () => {
    const result = computeSeoScore({});
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.score).toBeLessThanOrEqual(20);
    const labels = result.checks.map((c) => c.label);
    expect(labels.length).toBe(10);
  });

  it('reports per-check breakdowns with status flags', () => {
    const result = computeSeoScore({
      title: 'T',
      targetKeyword: 'zzz-unmatched-keyword',
    });
    const titleCheck = result.checks.find((c) => c.key === 'title-length')!;
    expect(titleCheck.status).toBe('warn');
    expect(titleCheck.max).toBeGreaterThan(0);
  });

  it('handles Arabic content without throwing (language-neutral)', () => {
    const arabicTitle = 'دليل تحسين محركات البحث في ٢٠٢٦';
    const arabicContent = [
      '## مقدمة',
      'هذا المقال يشرح تحسين محركات البحث وخطوات كتابة محتوى يتصدر نتائج جوجل.',
      ['## أسباب', 'الكلمات المفتاحية مهمة.', 'الروابط الداخلية ترفع الترتيب.'].join('\n\n'),
      '## خاتمة',
      'تطبيق هذه النصائح يضمن نتائج أفضل خلال أشهر.',
    ].join('\n\n');
    const result = computeSeoScore({ title: arabicTitle, content: arabicContent });
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.score).toBeLessThanOrEqual(100);
  });
});