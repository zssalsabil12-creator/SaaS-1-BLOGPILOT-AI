import { afterEach, describe, expect, it, vi } from 'vitest';
import { absoluteUrl, getSiteUrl } from '@/lib/site';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('getSiteUrl', () => {
  it('prefers NEXT_PUBLIC_SITE_URL over APP_URL over the default', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://preferred.com/');
    vi.stubEnv('APP_URL', 'https://fallback.com');
    expect(getSiteUrl()).toBe('https://preferred.com');
  });

  it('falls back to APP_URL', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');
    vi.stubEnv('APP_URL', 'https://fallback.com/');
    expect(getSiteUrl()).toBe('https://fallback.com');
  });

  it('falls back to the hardcoded default', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');
    vi.stubEnv('APP_URL', '');
    expect(getSiteUrl()).toBe('https://blogpilotai.netlify.app');
  });

  it('strips trailing slashes from the configured value', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://preferred.com///');
    expect(getSiteUrl()).toBe('https://preferred.com');
  });
});

describe('absoluteUrl', () => {
  it('joins the site URL with a leading-slash path', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://preferred.com');
    expect(absoluteUrl('/free-tools')).toBe('https://preferred.com/free-tools');
    expect(absoluteUrl('free-tools')).toBe('https://preferred.com/free-tools');
  });
});