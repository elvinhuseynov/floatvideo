import { describe, expect, it } from 'vitest';
import { BRAND, configuredUrl, isSafeExternalUrl } from '../../src/config/brand';

describe('isSafeExternalUrl', () => {
  it.each([
    ['https://ko-fi.com/example', true],
    ['https://www.patreon.com/x?y=1', true],
    ['http://ko-fi.com/example', false],
    ['javascript:alert(1)', false],
    ['data:text/html,hi', false],
    ['https://user:pass@example.com', false],
    ['', false],
    ['   ', false],
    ['not a url', false],
    [undefined, false],
    [42, false],
  ])('%s → %s', (input, expected) => {
    expect(isSafeExternalUrl(input)).toBe(expected);
  });

  it('hides unconfigured links', () => {
    expect(configuredUrl('')).toBeNull();
    expect(configuredUrl('https://example.com')).toBe('https://example.com');
  });

  it('ships without a real donation account', () => {
    expect(BRAND.donationUrl).toBe('');
  });
});
