import { describe, expect, it } from 'vitest';
import { countSummaryWords, getSummaryWordRange, prepareSummaryInput } from '@/lib/free-tools/summary-length';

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

  it('counts Chinese and Japanese word segments without spaces', () => {
    expect(countSummaryWords('人工智能工具用于内容总结')).toBeGreaterThan(1);
    expect(prepareSummaryInput('検索エンジン最適化ツールを使います').wordsIn).toBeGreaterThan(1);
  });


  it('calculates summary targets from the exact portion sent to the model', () => {
    const source = 'word '.repeat(6000);
    const prepared = prepareSummaryInput(source);

    expect(prepared.charactersAnalyzed).toBe(25_000);
    expect(prepared.truncatedInput).toBe(true);
    expect(prepared.wordsIn).toBe(5_000);
    expect(getSummaryWordRange(prepared.wordsIn, 'medium')).toEqual({ minWords: 1_750, maxWords: 2_500 });
  });

  it('marks short inputs as complete without changing their contents', () => {
    const prepared = prepareSummaryInput('One two three.');
    expect(prepared.text).toBe('One two three.');
    expect(prepared.charactersAnalyzed).toBe(14);
    expect(prepared.truncatedInput).toBe(false);
    expect(prepared.wordsIn).toBe(3);
  });
});
