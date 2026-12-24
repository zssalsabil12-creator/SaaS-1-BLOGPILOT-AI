import { describe, expect, it } from 'vitest';
import { countSummaryWords, getSummaryWordRange } from '@/lib/free-tools/summary-length';

describe('AI summarizer length targets', () => {
  it('targets a real reduction for medium summaries', () => {
    expect(getSummaryWordRange(100, 'medium')).toEqual({ minWords: 35, maxWords: 50 });
  });

  it('keeps short and long modes proportionate to the source', () => {
    expect(getSummaryWordRange(200, 'short')).toEqual({ minWords: 30, maxWords: 50 });
    expect(getSummaryWordRange(200, 'long')).toEqual({ minWords: 120, maxWords: 150 });
  });

  it('counts generated words consistently', () => {
    expect(countSummaryWords('  One\n two   three ')).toBe(3);
  });
});
