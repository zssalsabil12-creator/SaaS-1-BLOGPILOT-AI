import { describe, expect, it } from 'vitest';
import {
  countPatternMatches,
  countTextWords,
  extractAllCapsWords,
  splitTextSentences,
  tokenizeText,
} from '@/lib/free-tools/text-analysis';

describe('Unicode-aware free-tool text analysis', () => {
  it('tokenizes Arabic and accented Latin words without dropping them', () => {
    expect(tokenizeText('تحليل المحتوى العربي SEO análisis')).toEqual([
      'تحليل', 'المحتوى', 'العربي', 'seo', 'análisis',
    ]);
  });

  it('recognizes Arabic and full-width sentence punctuation without spaces', () => {
    expect(splitTextSentences('هذه جملة. وهذه أخرى؟ نعم！')).toEqual([
      'هذه جملة.',
      'وهذه أخرى؟',
      'نعم！',
    ]);
    expect(splitTextSentences('这是一句。下一句！')).toEqual([
      '这是一句。',
      '下一句！',
    ]);
    expect(splitTextSentences('The value is 3.14. Next sentence.')).toEqual([
      'The value is 3.14.',
      'Next sentence.',
    ]);
  });

  it('segments Chinese and Japanese words without whitespace', () => {
    expect(countTextWords('人工智能工具用于内容总结')).toBeGreaterThan(1);
    expect(countTextWords('検索エンジン最適化ツールを使います')).toBeGreaterThan(1);
  });

  it('counts every keyword occurrence, not only the first', () => {
    expect(countPatternMatches(
      'However, therefore, and furthermore.',
      /however|therefore|furthermore/i,
    )).toBe(3);
  });

  it('extracts uppercase acronyms without matching uppercase suffixes inside names', () => {
    expect(extractAllCapsWords('AI, SEO, OpenAI, and NASA-2')).toEqual([
      'AI', 'SEO', 'NASA-2',
    ]);
  });
});
