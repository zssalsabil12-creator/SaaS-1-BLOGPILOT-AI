import { describe, expect, it } from 'vitest';
import { checkBodySize, checkTextLength, checkUrlLength } from '@/lib/input-limits';

describe('checkUrlLength', () => {
  it('accepts normal URLs and the exact 2048 boundary', () => {
    expect(checkUrlLength('https://example.com').ok).toBe(true);
    expect(checkUrlLength(`https://a.com/${'x'.repeat(2032)}`).ok).toBe(true);
  });

  it('rejects URLs over 2048 characters', () => {
    const r = checkUrlLength(`https://a.com/${'x'.repeat(2500)}`);
    expect(r.ok).toBe(false);
    expect(r.error).toContain('2048');
  });
});

describe('checkTextLength', () => {
  it('enforces the default 50k cap at the boundary', () => {
    expect(checkTextLength('x'.repeat(50_000)).ok).toBe(true);
    expect(checkTextLength('x'.repeat(50_001)).ok).toBe(false);
  });

  it('honors a custom max length', () => {
    expect(checkTextLength('abc', 4).ok).toBe(true);
    expect(checkTextLength('abc', 3).ok).toBe(true); // boundary: 3 > 3 is false
    expect(checkTextLength('abc', 2).ok).toBe(false);
  });
});

describe('checkBodySize', () => {
  it('rejects requests whose content-length exceeds the cap', async () => {
    const req = new Request('http://localhost/', {
      headers: { 'content-length': String(2 * 1024 * 1024) },
    });
    const r = await checkBodySize(req, 1024 * 1024);
    expect(r.ok).toBe(false);
    expect(r.error).toContain('KB');
  });

  it('accepts small bodies', async () => {
    const req = new Request('http://localhost/', {
      headers: { 'content-length': '100' },
    });
    expect((await checkBodySize(req)).ok).toBe(true);
  });
});