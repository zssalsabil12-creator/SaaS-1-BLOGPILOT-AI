import { describe, expect, it } from 'vitest';
import {
  cn,
  escapeCsvCell,
  formatDateRelative,
  maskKey,
  slugify,
  truncate,
  wordCount,
} from '@/lib/utils';
import { apiError } from '@/lib/api-error';
import { AIUnavailableError } from '@/lib/ai/errors';

describe('cn', () => {
  it('merges clsx inputs and applies tailwind-merge overrides', () => {
    expect(cn('p-2', 'p-4')).toBe('p-4');
    expect(cn('a', 'b', false, null, undefined, 0, '')).toBe('a b');
  });
});

describe('slugify', () => {
  it('lowercases, strips punctuation and collapses separators', () => {
    expect(slugify('Hello World!')).toBe('hello-world');
    expect(slugify('  C++ vs Rust (2026)  ')).toBe('c-vs-rust-2026');
    expect(slugify('already-kebab_case')).toBe('already-kebab-case');
  });
});

describe('wordCount', () => {
  it('counts whitespace-separated tokens', () => {
    expect(wordCount('')).toBe(0);
    expect(wordCount('   ')).toBe(0);
    expect(wordCount('one two three')).toBe(3);
    expect(wordCount('tab\tseparated\nhere')).toBe(3);
  });
});

describe('truncate', () => {
  it('returns the string unchanged when under the limit', () => {
    expect(truncate('short', 10)).toBe('short');
  });
  it('cuts and appends an ellipsis when over', () => {
    expect(truncate('hello world', 5)).toBe('hello…');
  });
});

describe('maskKey', () => {
  it('keeps a visible prefix and suffix, masking the middle', () => {
    expect(maskKey('abcdefghij', 2)).toBe('ab••••••ij');
  });
  it('fully masks short secrets', () => {
    expect(maskKey('ab', 2)).toBe('**');
    expect(maskKey('', 2)).toBe('');
  });
});

describe('escapeCsvCell — CSV formula-injection defense', () => {
  it('prefixes formula-like cells with a single quote', () => {
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell('+cmd|/C calc')).toBe("'+cmd|/C calc");
    expect(escapeCsvCell('-1+2-1')).toBe("'-1+2-1");
    expect(escapeCsvCell('@import export')).toBe("'@import export");
  });

  it('RFC-4180 quotes cells containing separators and doubles inner quotes', () => {
    expect(escapeCsvCell('a,b')).toBe('"a,b"');
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvCell('line1\nline2')).toBe('"line1\nline2"');
  });

  it('leaves plain cells untouched', () => {
    expect(escapeCsvCell('plain')).toBe('plain');
    expect(escapeCsvCell(42)).toBe('42');
    expect(escapeCsvCell(null)).toBe('');
  });
});

describe('formatDateRelative', () => {
  it('labels recent moments as "Just now"', () => {
    expect(formatDateRelative(new Date())).toBe('Just now');
  });
});

describe('apiError', () => {
  it('maps a not-configured AI error to 503 with a safe payload', async () => {
    const res = apiError('unit', new AIUnavailableError('not_configured', 'no key'));
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.code).toBe('ai_not_configured');
    expect(body.ok).toBe(false);
  });

  it('keeps unknown errors generic so internals never leak', async () => {
    const res = apiError('unit', new Error('postgres:native password leaked'));
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe('An internal error occurred. Please try again.');
    expect(JSON.stringify(body)).not.toContain('password');
  });
});