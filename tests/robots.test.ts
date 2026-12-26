import { describe, expect, it } from 'vitest';
import robots from '@/app/robots';
import { metadata as loginMetadata } from '@/app/login/layout';
import { metadata as signupMetadata } from '@/app/signup/layout';

describe('robots and authentication-page indexability', () => {
  it('allows crawlers to fetch login and signup so they can see noindex metadata', () => {
    const rules = robots().rules ?? [];
    for (const agent of ['Googlebot', 'Bingbot', '*']) {
      const rule = rules.find((entry) => entry.userAgent === agent);
      expect(rule).toBeDefined();
      expect(rule?.disallow).not.toContain('/login');
      expect(rule?.disallow).not.toContain('/signup');
    }
  });

  it('keeps private application and API paths disallowed', () => {
    const rules = robots().rules ?? [];
    for (const agent of ['Googlebot', 'Bingbot', '*']) {
      const rule = rules.find((entry) => entry.userAgent === agent);
      expect(rule?.disallow).toContain('/api/');
      expect(rule?.disallow).toContain('/dashboard');
      expect(rule?.disallow).toContain('/admin');
    }
  });

  it('marks login and signup routes noindex and nofollow', () => {
    expect(loginMetadata.robots).toMatchObject({ index: false, follow: true, googleBot: { index: false, follow: true } });
    expect(signupMetadata.robots).toMatchObject({ index: false, follow: true, googleBot: { index: false, follow: true } });
  });
});
