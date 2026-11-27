import { describe, expect, it } from 'vitest';
import { isFrameStatus, isPiPResult } from '../../src/core/messaging/agentApi';
import {
  isBackgroundToContentMessage,
  isContentToBackgroundMessage,
} from '../../src/core/messaging/messages';

describe('message validation', () => {
  it('accepts well-formed content messages', () => {
    expect(isContentToBackgroundMessage({ type: 'floatvideo:pip-state', active: true })).toBe(true);
    expect(isContentToBackgroundMessage({ type: 'floatvideo:open-settings' })).toBe(true);
  });

  it.each([
    null,
    undefined,
    'floatvideo:pip-state',
    [],
    { type: 'floatvideo:pip-state' },
    { type: 'floatvideo:pip-state', active: 'yes' },
    { type: 'floatvideo:pip-state', active: true, extra: 1 },
    { type: 'floatvideo:open-settings', url: 'https://evil.example' },
    { type: 'other:pip-state', active: true },
    { type: 'floatvideo:unknown' },
  ])('rejects malformed content message %#', (msg) => {
    expect(isContentToBackgroundMessage(msg)).toBe(false);
  });

  it('validates background messages', () => {
    expect(
      isBackgroundToContentMessage({ type: 'floatvideo:access-revoked', origins: ['*://a.com/*'] }),
    ).toBe(true);
    expect(isBackgroundToContentMessage({ type: 'floatvideo:access-revoked', origins: [1] })).toBe(
      false,
    );
    expect(isBackgroundToContentMessage({ type: 'floatvideo:access-revoked' })).toBe(false);
    expect(
      isBackgroundToContentMessage({
        type: 'floatvideo:access-revoked',
        origins: Array.from({ length: 1001 }, () => 'x'),
      }),
    ).toBe(false);
  });

  it('validates agent results crossing executeScript', () => {
    expect(isPiPResult({ ok: true, action: 'entered' })).toBe(true);
    expect(isPiPResult({ ok: false, error: 'no-video', message: 'x' })).toBe(true);
    expect(isPiPResult({ ok: false, error: 'made-up', message: 'x' })).toBe(false);
    expect(isPiPResult({ ok: true, action: 'deleted' })).toBe(false);
    expect(isPiPResult(null)).toBe(false);
    expect(
      isFrameStatus({
        v: 1,
        hostname: 'a.com',
        isTopFrame: true,
        siteEnabled: true,
        pipActive: false,
        videoCount: 0,
        candidate: null,
        blocker: 'no-video',
      }),
    ).toBe(true);
    expect(isFrameStatus({ v: 2 })).toBe(false);
  });
});
