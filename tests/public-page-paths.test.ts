import { describe, expect, it } from 'vitest';
import { isPublicPagePath } from '@/lib/public-page-paths';

describe('public page access', () => {
  it('keeps all legal pages available to signed-out visitors', () => {
    for (const pathname of [
      '/terms',
      '/privacy',
      '/cookies',
      '/contact',
      '/refund-policy',
      '/indexnow-key.txt',
    ]) {
      expect(isPublicPagePath(pathname)).toBe(true);
    }
  });

  it('allows nested public routes but does not make dashboard pages public', () => {
    expect(isPublicPagePath('/refund-policy/details')).toBe(true);
    expect(isPublicPagePath('/dashboard')).toBe(false);
    expect(isPublicPagePath('/dashboard/billing')).toBe(false);
  });
});
