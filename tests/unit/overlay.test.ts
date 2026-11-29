import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOST_TAG, OverlayController } from '../../src/components/overlay/OverlayController';
import { VideoDetector } from '../../src/core/detection/VideoDetector';
import { VideoRegistry } from '../../src/core/detection/VideoRegistry';
import { DEFAULT_SETTINGS, type OverlaySettings } from '../../src/core/storage/settings';
import { flush, makeVideo, nextFrame, setViewport } from './helpers/dom';

function pointer(type: string, x: number, y: number) {
  const e = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true }) as PointerEvent;
  window.dispatchEvent(e);
}

function setup(overrides: Partial<OverlaySettings> = {}) {
  const registry = new VideoRegistry();
  const detector = new VideoDetector(registry);
  detector.start();
  const onActivate = vi.fn(async () => ({ ok: true as const, action: 'entered' as const }));
  const overlay = new OverlayController({
    registry,
    detector,
    settings: { ...DEFAULT_SETTINGS.overlay, ...overrides },
    activeVideo: () => null,
    onActivate,
  });
  overlay.mount();
  return { registry, detector, overlay, onActivate };
}

describe('OverlayController', () => {
  let ctx: ReturnType<typeof setup> | null = null;

  beforeEach(() => {
    document.body.replaceChildren();
    document.querySelectorAll(HOST_TAG).forEach((el) => el.remove());
    setViewport(1280, 800);
  });

  afterEach(() => {
    ctx?.overlay.destroy();
    ctx?.detector.stop();
    ctx?.registry.destroy();
    ctx = null;
  });

  it('creates exactly one host, outside the page layout', () => {
    makeVideo();
    ctx = setup();
    const second = new OverlayController({
      registry: ctx.registry,
      settings: DEFAULT_SETTINGS.overlay,
      activeVideo: () => null,
      onActivate: ctx.onActivate,
    });
    second.mount();
    expect(document.querySelectorAll(HOST_TAG)).toHaveLength(1);
    const host = document.querySelector(HOST_TAG) as HTMLElement;
    expect(host.parentElement).toBe(document.documentElement);
    expect(host.getAttribute('style')).toContain('pointer-events: none !important');
    expect(host.getAttribute('style')).toContain('position: fixed !important');
    second.destroy();
    expect(document.querySelectorAll(HOST_TAG)).toHaveLength(0);
  });

  it('shows the button while hovering an eligible video and hides after leaving', async () => {
    const video = makeVideo({ rect: { left: 100, top: 100, width: 640, height: 360 } });
    ctx = setup();
    pointer('pointermove', 300, 300);
    await nextFrame();
    expect(ctx.overlay.currentTarget).toBe(video);

    pointer('pointermove', 1000, 700);
    await nextFrame();
    await new Promise((r) => setTimeout(r, 300));
    await nextFrame();
    expect(ctx.overlay.currentTarget).toBeNull();
  });

  it('does not show the button on tiny videos', async () => {
    makeVideo({ rect: { left: 0, top: 0, width: 120, height: 70 } });
    ctx = setup();
    pointer('pointermove', 50, 30);
    await nextFrame();
    expect(ctx.overlay.currentTarget).toBeNull();
  });

  it('picks the most specific video when players overlap', async () => {
    makeVideo({ rect: { left: 0, top: 0, width: 1200, height: 700 } });
    const small = makeVideo({ rect: { left: 100, top: 100, width: 400, height: 225 } });
    ctx = setup();
    pointer('pointermove', 200, 200);
    await nextFrame();
    expect(ctx.overlay.currentTarget).toBe(small);
  });

  it('detaches immediately when the video is removed', async () => {
    const video = makeVideo({ rect: { left: 0, top: 0, width: 640, height: 360 } });
    ctx = setup();
    pointer('pointermove', 100, 100);
    await nextFrame();
    expect(ctx.overlay.currentTarget).toBe(video);
    video.remove();
    await flush();
    await nextFrame();
    expect(ctx.overlay.currentTarget).toBeNull();
  });

  it('stays hidden when the button is turned off in settings', async () => {
    makeVideo();
    ctx = setup({ enabled: false });
    pointer('pointermove', 100, 100);
    await nextFrame();
    expect(ctx.overlay.currentTarget).toBeNull();
  });

  it('in "always" mode shows the button on the main visible video without hovering', async () => {
    const video = makeVideo({ rect: { left: 0, top: 0, width: 800, height: 450 } });
    ctx = setup({ visibility: 'always' });
    await nextFrame();
    expect(ctx.overlay.currentTarget).toBe(video);
  });

  it('re-attaches if the page removes its host, but yields to a newer copy', async () => {
    const video = makeVideo({ rect: { left: 0, top: 0, width: 640, height: 360 } });
    ctx = setup();
    document.querySelector(HOST_TAG)!.remove();
    pointer('pointermove', 100, 100);
    await nextFrame();
    expect(document.querySelectorAll(HOST_TAG)).toHaveLength(1);
    expect(ctx.overlay.currentTarget).toBe(video);

    // A newer FloatVideo instance mounts its own host and removes ours.
    const newer = new OverlayController({
      registry: ctx.registry,
      settings: DEFAULT_SETTINGS.overlay,
      activeVideo: () => null,
      onActivate: ctx.onActivate,
    });
    newer.mount();
    pointer('pointermove', 110, 110);
    await nextFrame();
    expect(ctx.overlay.isMounted).toBe(false);
    expect(document.querySelectorAll(HOST_TAG)).toHaveLength(1);
    newer.destroy();
  });

  it('removes its window listeners on destroy', async () => {
    makeVideo();
    ctx = setup();
    const removeSpy = vi.spyOn(window, 'removeEventListener');
    ctx.overlay.destroy();
    const removed = removeSpy.mock.calls.map((c) => c[0]);
    expect(removed).toEqual(
      expect.arrayContaining(['pointermove', 'pointerdown', 'scroll', 'resize']),
    );
    pointer('pointermove', 100, 100);
    await nextFrame();
    expect(ctx.overlay.currentTarget).toBeNull();
    expect(document.querySelector(HOST_TAG)).toBeNull();
  });

  describe('full screen', () => {
    function setFullscreen(el: Element | null) {
      Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: el });
      document.dispatchEvent(new Event('fullscreenchange'));
    }

    afterEach(() => {
      Reflect.deleteProperty(document, 'fullscreenElement');
    });

    it('hides the button while the page is in full screen, and brings it back after', async () => {
      const video = makeVideo({ rect: { left: 0, top: 0, width: 1280, height: 800 } });
      ctx = setup();
      pointer('pointermove', 600, 400);
      await nextFrame();
      expect(ctx.overlay.currentTarget).toBe(video);

      setFullscreen(video.parentElement);
      await nextFrame();
      expect(ctx.overlay.currentTarget).toBeNull();
      pointer('pointermove', 610, 410);
      await nextFrame();
      expect(ctx.overlay.currentTarget).toBeNull();

      setFullscreen(null);
      pointer('pointermove', 620, 420);
      await nextFrame();
      expect(ctx.overlay.currentTarget).toBe(video);
    });

    it('also stays hidden in full screen in "always" mode', async () => {
      const video = makeVideo({ rect: { left: 0, top: 0, width: 1280, height: 800 } });
      ctx = setup({ visibility: 'always' });
      await nextFrame();
      expect(ctx.overlay.currentTarget).toBe(video);
      setFullscreen(video);
      await nextFrame();
      expect(ctx.overlay.currentTarget).toBeNull();
    });

    it('shows the button in full screen when the user turned that on', async () => {
      const video = makeVideo({ rect: { left: 0, top: 0, width: 1280, height: 800 } });
      ctx = setup({ showInFullscreen: true });
      setFullscreen(video.parentElement);
      pointer('pointermove', 600, 400);
      await nextFrame();
      expect(ctx.overlay.currentTarget).toBe(video);
    });
  });

  it('does not keep the button up just because a click focused the player', async () => {
    const video = makeVideo({ rect: { left: 0, top: 0, width: 640, height: 360 } });
    const player = video;
    player.tabIndex = 0;
    ctx = setup();
    vi.spyOn(player, 'matches').mockImplementation((sel: string) => sel !== ':focus-visible');
    player.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
    await nextFrame();
    expect(ctx.overlay.currentTarget).toBeNull();
  });

  it('shows the button for a player reached with the keyboard', async () => {
    const video = makeVideo({ rect: { left: 0, top: 0, width: 640, height: 360 } });
    const player = video;
    player.tabIndex = 0;
    ctx = setup();
    vi.spyOn(player, 'matches').mockImplementation(() => true);
    player.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
    await nextFrame();
    expect(ctx.overlay.currentTarget).toBe(video);
  });
});
