export type SummaryLength = 'short' | 'medium' | 'long';

const RANGES: Record<SummaryLength, { min: number; max: number }> = {
  short: { min: 0.15, max: 0.25 },
  medium: { min: 0.35, max: 0.50 },
  long: { min: 0.60, max: 0.75 },
};

export function getSummaryWordRange(inputWords: number, length: SummaryLength): { minWords: number; maxWords: number } {
  const total = Math.max(1, Math.floor(inputWords));
  const range = RANGES[length];
  return {
    minWords: Math.max(1, Math.floor(total * range.min)),
    maxWords: Math.max(1, Math.ceil(total * range.max)),
  };
}

export function countSummaryWords(value: string): number {
  return value.trim().split(/\s+/).filter(Boolean).length;
}
