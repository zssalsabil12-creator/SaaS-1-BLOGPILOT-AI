import { describe, expect, it } from 'vitest';
import { inspectAffiliateLinkUrl } from '@/lib/free-tools/affiliate-link-inspector';

describe('affiliate link URL inspection', () => {
  it('normalizes absolute HTTP and HTTPS URLs', () => {
    const https = inspectAffiliateLinkUrl(' https://example.com/deal ');
    const http = inspectAffiliateLinkUrl('http://example.com');
    expect(https.valid).toBe(true);
    expect(https.normalizedUrl).toBe('https://example.com/deal');
    expect(https.hostname).toBe('example.com');
    expect(http.valid).toBe(true);
    expect(http.normalizedUrl).toBe('http://example.com/');
  });

  it('rejects malformed, relative, and non-HTTP URLs', () => {
    expect(inspectAffiliateLinkUrl('not a URL').valid).toBe(false);
    expect(inspectAffiliateLinkUrl('/relative/path').valid).toBe(false);
    expect(inspectAffiliateLinkUrl('javascript:alert(1)').valid).toBe(false);
    expect(inspectAffiliateLinkUrl('ftp://example.com/file').valid).toBe(false);
  });

  it('rejects URLs with embedded credentials', () => {
    const result = inspectAffiliateLinkUrl('https://user:password@example.com/affiliate');
    expect(result.valid).toBe(false);
    expect(result.error).toContain('passwords');
  });

  it('returns common affiliate query parameter names without mixing in their values', () => {
    const result = inspectAffiliateLinkUrl('https://shop.example/p?AFF_ID=123&subid=xyz&ordinary=value&ref_id=abc');
    expect(result.valid).toBe(true);
    expect(result.trackingParameterNames).toEqual(['aff_id', 'subid', 'ref_id']);
    expect(result.trackingParameterNames.join(',')).not.toContain('123');
    expect(result.trackingParameterNames.join(',')).not.toContain('xyz');
  });

  it('does not treat ordinary UTM tags as proof of affiliate tracking', () => {
    const result = inspectAffiliateLinkUrl('https://example.com/?utm_source=newsletter&utm_campaign=spring');
    expect(result.valid).toBe(true);
    expect(result.trackingParameterNames).toEqual([]);
  });

  it('detects provider-specific prefixed referral parameters', () => {
    const result = inspectAffiliateLinkUrl('https://example.com/?affiliate_campaign=42&partner-code=abc');
    expect(result.trackingParameterNames).toEqual(['affiliate_campaign', 'partner-code']);
  });

  it('rejects overlong and empty input', () => {
    expect(inspectAffiliateLinkUrl('').error).toContain('Enter a URL');
    expect(inspectAffiliateLinkUrl('https://example.com/' + 'a'.repeat(2050)).error).toContain('2,048');
  });
});
