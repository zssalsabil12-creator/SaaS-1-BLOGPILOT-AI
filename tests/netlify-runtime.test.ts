import { describe, expect, it } from 'vitest';
import { isNetlifyFunctionRuntime } from '@/lib/netlify-runtime';

describe('isNetlifyFunctionRuntime', () => {
  it('detects Netlify during build when NETLIFY is true', () => {
    expect(isNetlifyFunctionRuntime({ NETLIFY: 'true' })).toBe(true);
  });

  it('detects deployed Netlify Functions using SITE_ID', () => {
    expect(isNetlifyFunctionRuntime({ SITE_ID: 'site-id' })).toBe(true);
  });

  it('does not treat an unrelated production host as Netlify', () => {
    expect(isNetlifyFunctionRuntime({})).toBe(false);
    expect(isNetlifyFunctionRuntime({ NETLIFY: 'false' })).toBe(false);
    expect(isNetlifyFunctionRuntime({ SITE_ID: '   ' })).toBe(false);
  });
});
