import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { youtubeAdapter } from '../../src/adapters/youtube/youtubeAdapter';
import { adapterForHost } from '../../src/adapters/SiteAdapterRegistry';
import { looksLikeAdContainer } from '../../src/adapters/generic/genericAdapter';
import { VideoDetector } from '../../src/core/detection/VideoDetector';
import { VideoRegistry } from '../../src/core/detection/VideoRegistry';
import { deepQueryVideos } from '../../src/core/detection/deepQuery';
import { flush, makeVideo } from './helpers/dom';

describe('VideoRegistry', () => {
  it('adds once, removes, prunes disconnected videos and notifies', () => {
    const registry = new VideoRegistry();
    const events: string[] = [];
    registry.subscribe((e) => events.push(e.type));
    const v = makeVideo();
    expect(registry.add(v)).toBe(true);
    expect(registry.add(v)).toBe(false);
    v.remove();
    registry.prune();
    expect(registry.size).toBe(0);
    expect(events).toEqual(['added', 'removed']);
    registry.destroy();
  });

  it('does not register detached videos', () => {
    const registry = new VideoRegistry();
    expect(registry.add(document.createElement('video'))).toBe(false);
  });

  it('records interactions only for known videos', () => {
    const registry = new VideoRegistry();
    const v = makeVideo();
    const other = makeVideo();
    registry.add(v);
    registry.noteInteraction(v, 123);
    registry.noteInteraction(other, 456);
    expect(registry.lastInteraction(v)).toBe(123);
    expect(registry.lastInteraction(other)).toBeUndefined();
  });
});

describe('VideoDetector', () => {
  let registry: VideoRegistry;
  let detector: VideoDetector;

  beforeEach(() => {
    document.body.replaceChildren();
    registry = new VideoRegistry();
  });

  afterEach(() => {
    detector?.stop();
    registry.destroy();
  });

  it('finds videos present at start', () => {
    makeVideo();
    makeVideo();
    detector = new VideoDetector(registry);
    detector.start();
    expect(registry.size).toBe(2);
  });

  it('detects dynamically inserted videos, including nested ones', async () => {
    detector = new VideoDetector(registry);
    detector.start();
    const wrapper = document.createElement('div');
    wrapper.innerHTML = '<section><div><video></video></div></section>';
    document.body.append(wrapper);
    makeVideo();
    await flush();
    expect(registry.size).toBe(2);
  });

  it('drops removed videos and picks up replacements', async () => {
    const old = makeVideo();
    detector = new VideoDetector(registry);
    detector.start();
    expect(registry.has(old)).toBe(true);

    const replacement = document.createElement('video');
    old.replaceWith(replacement);
    await flush();
    expect(registry.has(old)).toBe(false);
    expect(registry.has(replacement)).toBe(true);
  });

  it('keeps a video that is moved within the page', async () => {
    const v = makeVideo();
    const target = document.createElement('div');
    document.body.append(target);
    detector = new VideoDetector(registry);
    detector.start();
    target.append(v); // remove + insert in the same task
    await flush();
    expect(registry.has(v)).toBe(true);
  });

  it('finds videos in open shadow roots (initial sweep and later insertion)', async () => {
    const host = document.createElement('div');
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.append(document.createElement('video'));
    document.body.append(host);

    detector = new VideoDetector(registry);
    detector.start();
    // The shadow sweep runs when idle.
    await new Promise((r) => setTimeout(r, 30));
    expect(registry.size).toBe(1);

    shadow.append(document.createElement('video'));
    await flush();
    expect(registry.size).toBe(2);
  });

  it('registers videos announced by media events', () => {
    detector = new VideoDetector(registry);
    detector.start();
    // A video created inside a closed-off subtree the observer missed.
    const v = makeVideo();
    registry.remove(v);
    v.dispatchEvent(new Event('play'));
    expect(registry.has(v)).toBe(true);
  });

  it('stops observing after stop()', async () => {
    detector = new VideoDetector(registry);
    detector.start();
    detector.stop();
    makeVideo();
    await flush();
    expect(registry.size).toBe(0);
  });

  it('rescans on YouTube SPA navigation events', async () => {
    detector = new VideoDetector(registry, { adapter: youtubeAdapter });
    detector.start();
    const first = makeVideo();
    await flush();
    expect(registry.has(first)).toBe(true);

    // Simulate a navigation that swaps the page content without mutations being observed.
    detector.stop();
    document.body.replaceChildren();
    detector.start();
    const second = makeVideo();
    document.dispatchEvent(new Event('yt-navigate-finish'));
    await flush();
    expect(registry.has(first)).toBe(false);
    expect(registry.has(second)).toBe(true);
  });
});

describe('deepQueryVideos', () => {
  it('pierces nested open shadow roots but not closed ones', () => {
    document.body.replaceChildren();
    const outer = document.createElement('div');
    const s1 = outer.attachShadow({ mode: 'open' });
    const inner = document.createElement('div');
    const s2 = inner.attachShadow({ mode: 'open' });
    s2.append(document.createElement('video'));
    s1.append(inner);
    const closedHost = document.createElement('div');
    closedHost.attachShadow({ mode: 'closed' }).append(document.createElement('video'));
    document.body.append(outer, closedHost, document.createElement('video'));
    expect(deepQueryVideos(document)).toHaveLength(2);
  });
});

describe('site adapters', () => {
  it('selects the YouTube adapter by host', () => {
    expect(adapterForHost('www.youtube.com').id).toBe('youtube');
    expect(adapterForHost('m.youtube.com').id).toBe('youtube');
    expect(adapterForHost('www.youtube-nocookie.com').id).toBe('youtube');
    expect(adapterForHost('notyoutube.com').id).toBe('generic');
  });

  it('ignores YouTube hover previews and recognizes the main player', () => {
    document.body.innerHTML =
      '<div id="movie_player" class="html5-video-player"><video class="html5-main-video"></video></div>' +
      '<div id="inline-preview-player"><video></video></div>';
    const [main, preview] = Array.from(document.querySelectorAll('video'));
    expect(youtubeAdapter.isPrimary!(main!)).toBe(true);
    expect(youtubeAdapter.isIgnored!(main!)).toBe(false);
    expect(youtubeAdapter.isIgnored!(preview!)).toBe(true);
  });

  it('flags ad-looking containers heuristically without matching words like "header"', () => {
    document.body.innerHTML =
      '<div class="ad-container"><video id="a"></video></div><div class="header shadow"><video id="b"></video></div>';
    expect(looksLikeAdContainer(document.getElementById('a') as HTMLVideoElement)).toBe(true);
    expect(looksLikeAdContainer(document.getElementById('b') as HTMLVideoElement)).toBe(false);
  });
});
