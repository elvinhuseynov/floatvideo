import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NativePiPAdapter } from '../../src/core/pip/NativePiPAdapter';
import {
  mapPiPError,
  PictureInPictureController,
} from '../../src/core/pip/PictureInPictureController';
import { chooseFrame, type FrameStatusEntry } from '../../src/core/pip/tabActions';
import { PipTabStore } from '../../src/core/background/pipTabStore';
import { domException, installFakePiP, makeVideo } from './helpers/dom';

describe('NativePiPAdapter.check', () => {
  beforeEach(() => {
    document.body.replaceChildren();
    installFakePiP();
  });

  it('accepts a normal video', () => {
    expect(new NativePiPAdapter().check(makeVideo())).toEqual({ ok: true });
  });

  it('respects disablePictureInPicture', () => {
    expect(new NativePiPAdapter().check(makeVideo({ disablePictureInPicture: true }))).toEqual({
      ok: false,
      error: 'disabled-by-site',
    });
  });

  it('reports videos without metadata', () => {
    expect(new NativePiPAdapter().check(makeVideo({ readyState: 0 }))).toEqual({
      ok: false,
      error: 'not-ready',
    });
  });

  it('reports a blocked document (permissions policy)', () => {
    Object.defineProperty(document, 'pictureInPictureEnabled', {
      configurable: true,
      value: false,
    });
    expect(new NativePiPAdapter().check(makeVideo())).toEqual({ ok: false, error: 'blocked' });
  });
});

describe('PictureInPictureController', () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  it('enters, reports state and exits on toggle', async () => {
    const fake = installFakePiP();
    const onStateChange = vi.fn();
    const ctl = new PictureInPictureController({ adapter: new NativePiPAdapter(), onStateChange });
    const v = makeVideo();

    expect(await ctl.toggle(v)).toEqual({ ok: true, action: 'entered' });
    expect(fake.request).toHaveBeenCalledTimes(1);
    expect(ctl.isActive()).toBe(true);
    expect(onStateChange).toHaveBeenLastCalledWith(true, v);

    expect(await ctl.toggle(v)).toEqual({ ok: true, action: 'exited' });
    expect(ctl.isActive()).toBe(false);
    expect(onStateChange).toHaveBeenLastCalledWith(false, null);
    ctl.destroy();
  });

  it('switches to another video while one is floating', async () => {
    const fake = installFakePiP();
    const ctl = new PictureInPictureController({ adapter: new NativePiPAdapter() });
    const a = makeVideo();
    const b = makeVideo();
    await ctl.toggle(a);
    expect(await ctl.toggle(b)).toEqual({ ok: true, action: 'entered' });
    expect(fake.current).toBe(b);
  });

  it('returns errors instead of throwing', async () => {
    installFakePiP({ reject: () => domException('NotAllowedError') });
    const ctl = new PictureInPictureController({ adapter: new NativePiPAdapter() });
    const result = await ctl.enter(makeVideo());
    expect(result).toMatchObject({ ok: false, error: 'needs-user-gesture' });
    expect(await ctl.enter(null)).toMatchObject({ ok: false, error: 'no-video' });
  });

  it('does not call the API for site-disabled videos', async () => {
    const fake = installFakePiP();
    const ctl = new PictureInPictureController({ adapter: new NativePiPAdapter() });
    expect(await ctl.enter(makeVideo({ disablePictureInPicture: true }))).toMatchObject({
      ok: false,
      error: 'disabled-by-site',
    });
    expect(fake.request).not.toHaveBeenCalled();
  });

  it('coalesces concurrent requests', async () => {
    const fake = installFakePiP();
    const ctl = new PictureInPictureController({ adapter: new NativePiPAdapter() });
    const v = makeVideo();
    const [a, b] = await Promise.all([ctl.enter(v), ctl.enter(v)]);
    expect(a).toEqual(b);
    expect(fake.request).toHaveBeenCalledTimes(1);
  });

  it('removes its listeners on destroy', async () => {
    installFakePiP();
    const onStateChange = vi.fn();
    const ctl = new PictureInPictureController({ adapter: new NativePiPAdapter(), onStateChange });
    ctl.destroy();
    makeVideo().dispatchEvent(new Event('enterpictureinpicture', { bubbles: true }));
    expect(onStateChange).not.toHaveBeenCalled();
  });

  it('maps DOMException names', () => {
    expect(mapPiPError(domException('InvalidStateError'))).toBe('not-ready');
    expect(mapPiPError(domException('NotSupportedError'))).toBe('not-supported');
    expect(mapPiPError(domException('SecurityError'))).toBe('blocked');
    expect(mapPiPError('weird')).toBe('unknown');
  });
});

describe('chooseFrame', () => {
  const frame = (
    frameId: number,
    patch: Partial<FrameStatusEntry['status']>,
  ): FrameStatusEntry => ({
    frameId,
    status: {
      v: 1,
      hostname: 'a.com',
      isTopFrame: frameId === 0,
      siteEnabled: true,
      pipActive: false,
      videoCount: 1,
      candidate: null,
      blocker: null,
      ...patch,
    },
  });
  const cand = (score: number) => ({
    width: 640,
    height: 360,
    playing: true,
    muted: false,
    live: false,
    score,
    pipDisabledBySite: false,
  });

  it('prefers the floating frame, then the best candidate, then the top frame', () => {
    expect(
      chooseFrame([frame(0, { candidate: cand(90) }), frame(3, { pipActive: true })])?.frameId,
    ).toBe(3);
    expect(
      chooseFrame([frame(0, { candidate: cand(10) }), frame(5, { candidate: cand(70) })])?.frameId,
    ).toBe(5);
    expect(chooseFrame([frame(0, {}), frame(2, {})])?.frameId).toBe(0);
    expect(chooseFrame([])).toBeNull();
  });
});

describe('PipTabStore', () => {
  it('stores, validates and clears the floating tab', async () => {
    const data: Record<string, unknown> = {};
    const store = new PipTabStore({
      get: async (k) => (k in data ? { [k]: data[k] } : {}),
      set: async (items) => void Object.assign(data, items),
      remove: async (k) => void delete data[k],
    });
    expect(await store.get()).toBeNull();
    await store.set({ tabId: 4, windowId: 1, frameId: 0, since: 1 });
    expect(await store.get()).toMatchObject({ tabId: 4 });
    await store.clear(99);
    expect(await store.get()).not.toBeNull();
    await store.clear(4);
    expect(await store.get()).toBeNull();
    data['floatvideo:pip-tab'] = { tabId: 'x' };
    expect(await store.get()).toBeNull();
  });
});
