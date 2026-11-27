import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOST_TAG } from '../../src/components/overlay/OverlayController';
import { VideoAgent, type AgentHost } from '../../src/core/agent/VideoAgent';
import { DEFAULT_SETTINGS, withSiteEnabled, type Settings } from '../../src/core/storage/settings';
import { domException, flush, installFakePiP, makeVideo, setViewport } from './helpers/dom';

function host(alive = true) {
  const subscribers = new Set<(s: Settings) => void>();
  const h: AgentHost & { emit(s: Settings): void; reports: boolean[] } = {
    reports: [],
    isAlive: () => alive,
    reportPipState(active) {
      h.reports.push(active);
    },
    subscribeSettings(cb) {
      subscribers.add(cb);
      return () => subscribers.delete(cb);
    },
    emit(s) {
      for (const cb of subscribers) cb(s);
    },
  };
  return h;
}

describe('VideoAgent', () => {
  let agent: VideoAgent | null = null;

  beforeEach(() => {
    document.body.replaceChildren();
    document.querySelectorAll(HOST_TAG).forEach((el) => el.remove());
    setViewport(1280, 800);
  });

  afterEach(() => {
    agent?.destroy();
    agent = null;
  });

  it('reports status for the best video and pops it out', async () => {
    installFakePiP();
    makeVideo({
      rect: { left: 0, top: 0, width: 320, height: 180 },
      muted: true,
      loop: true,
      paused: false,
    });
    const main = makeVideo({ rect: { left: 0, top: 200, width: 960, height: 540 }, paused: false });
    const h = host();
    agent = new VideoAgent(h, DEFAULT_SETTINGS);

    const status = agent.status();
    expect(status.videoCount).toBe(2);
    expect(status.candidate).toMatchObject({ width: 960, height: 540, playing: true });
    expect(status.blocker).toBeNull();

    expect(await agent.toggle()).toEqual({ ok: true, action: 'entered' });
    expect(document.pictureInPictureElement).toBe(main);
    expect(h.reports).toEqual([true]);
    expect(agent.status().pipActive).toBe(true);

    expect(await agent.toggle()).toEqual({ ok: true, action: 'exited' });
    expect(h.reports).toEqual([true, false]);
  });

  it('shows an in-page prompt when the browser demands a user gesture', async () => {
    installFakePiP({ reject: () => domException('NotAllowedError') });
    makeVideo();
    agent = new VideoAgent(host(), DEFAULT_SETTINGS);
    const result = await agent.toggle({ promptOnGestureError: true });
    expect(result).toMatchObject({ ok: false, error: 'needs-user-gesture' });
    expect(document.querySelectorAll(HOST_TAG)).toHaveLength(1);
  });

  it('reports site-disabled and tears the overlay down live', async () => {
    installFakePiP();
    makeVideo();
    const h = host();
    agent = new VideoAgent(h, DEFAULT_SETTINGS);
    expect(document.querySelectorAll(HOST_TAG)).toHaveLength(1);

    h.emit(withSiteEnabled(DEFAULT_SETTINGS, location.hostname, false));
    expect(document.querySelectorAll(HOST_TAG)).toHaveLength(0);
    expect(agent.status()).toMatchObject({
      siteEnabled: false,
      blocker: 'site-disabled',
      candidate: null,
    });
    expect(await agent.toggle()).toMatchObject({ ok: false, error: 'site-disabled' });

    h.emit(DEFAULT_SETTINGS);
    expect(document.querySelectorAll(HOST_TAG)).toHaveLength(1);
  });

  it('reports a site-level PiP opt-out as a blocker', () => {
    installFakePiP();
    makeVideo({ disablePictureInPicture: true });
    agent = new VideoAgent(host(), DEFAULT_SETTINGS);
    expect(agent.status().blocker).toBe('disabled-by-site');
  });

  it('cleans up completely on destroy', async () => {
    installFakePiP();
    makeVideo();
    const h = host();
    agent = new VideoAgent(h, DEFAULT_SETTINGS);
    agent.destroy();
    expect(document.querySelectorAll(HOST_TAG)).toHaveLength(0);
    expect(agent.isAlive()).toBe(false);
    makeVideo();
    await flush();
    const spy = vi.fn();
    h.reportPipState = spy;
    document
      .querySelector('video')!
      .dispatchEvent(new Event('enterpictureinpicture', { bubbles: true }));
    expect(spy).not.toHaveBeenCalled();
  });

  it('self-destructs when the extension context is gone', async () => {
    installFakePiP();
    makeVideo();
    agent = new VideoAgent(host(false), DEFAULT_SETTINGS);
    expect(agent.isAlive()).toBe(false);
    await agent.toggle();
    expect(document.querySelectorAll(HOST_TAG)).toHaveLength(0);
  });
});
