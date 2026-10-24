import { describe, expect, it } from 'vitest';
import { timingSafeStringCompare } from '@/lib/crypto';

describe('timingSafeStringCompare', () => {
  it('compares case-insensitively', () => {
    expect(timingSafeStringCompare('abc', 'ABC')).toBe(true);
    expect(timingSafeStringCompare('Webhook-Key', 'webhook-key')).toBe(true);
  });

  it('is false for different values and lengths (no length oracle)', () => {
    expect(timingSafeStringCompare('abc', 'abd')).toBe(false);
    expect(timingSafeStringCompare('abc', 'ab')).toBe(false);
  });

  it('coerces non-string inputs without throwing', () => {
    expect(timingSafeStringCompare('abc', 123 as unknown as string)).toBe(false);
    expect(timingSafeStringCompare('abc', null as unknown as string)).toBe(false);
  });
});