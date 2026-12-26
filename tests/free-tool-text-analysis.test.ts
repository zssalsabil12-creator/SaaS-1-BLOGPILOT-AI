import { describe, expect, it } from 'vitest';
import {
  countPatternMatches,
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

  it('recognizes Arabic and full-width sentence punctuation', () => {
    expect(splitTextSentences('هذه جملة. وهذه أخرى؟ نعم！')).toEqual([
      'هذه جملة.',
      'وهذه أخرى؟',
      'نعم！',
    ]);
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
