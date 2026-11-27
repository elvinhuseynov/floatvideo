import { vi } from 'vitest';

export interface RectInit {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function setRect(el: Element, r: RectInit): void {
  const rect = {
    x: r.left,
    y: r.top,
    left: r.left,
    top: r.top,
    width: r.width,
    height: r.height,
    right: r.left + r.width,
    bottom: r.top + r.height,
    toJSON() {
      return this;
    },
  } as DOMRect;
  el.getBoundingClientRect = () => rect;
}

export interface VideoInit {
  rect?: RectInit;
  paused?: boolean;
  muted?: boolean;
  loop?: boolean;
  autoplay?: boolean;
  readyState?: number;
  disablePictureInPicture?: boolean;
  parent?: ParentNode;
}

/** Creates a <video> with controllable media state (happy-dom has no media pipeline). */
export function makeVideo(init: VideoInit = {}): HTMLVideoElement {
  const video = document.createElement('video');
  Object.defineProperty(video, 'paused', { configurable: true, get: () => init.paused ?? true });
  Object.defineProperty(video, 'ended', { configurable: true, get: () => false });
  Object.defineProperty(video, 'readyState', {
    configurable: true,
    get: () => init.readyState ?? 4,
  });
  Object.defineProperty(video, 'duration', { configurable: true, get: () => 120 });
  video.muted = init.muted ?? false;
  video.loop = init.loop ?? false;
  video.autoplay = init.autoplay ?? false;
  if (init.disablePictureInPicture) video.setAttribute('disablepictureinpicture', '');
  Object.defineProperty(video, 'disablePictureInPicture', {
    configurable: true,
    get: () => video.hasAttribute('disablepictureinpicture'),
  });
  setRect(video, init.rect ?? { left: 0, top: 0, width: 640, height: 360 });
  (init.parent ?? document.body).appendChild(video);
  return video;
}

export function setViewport(width: number, height: number): void {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
}

/** Installs a minimal native PiP implementation on the document and videos. */
export function installFakePiP(options: { reject?: () => unknown } = {}) {
  let current: HTMLVideoElement | null = null;
  Object.defineProperty(document, 'pictureInPictureEnabled', { configurable: true, value: true });
  Object.defineProperty(document, 'pictureInPictureElement', {
    configurable: true,
    get: () => current,
  });
  const request = vi.fn(async function (this: HTMLVideoElement) {
    const err = options.reject?.();
    if (err) throw err;
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    current = this;
    this.dispatchEvent(new Event('enterpictureinpicture', { bubbles: true }));
    return {} as PictureInPictureWindow;
  });
  const exit = vi.fn(async () => {
    const prev = current;
    current = null;
    prev?.dispatchEvent(new Event('leavepictureinpicture', { bubbles: true }));
  });
  HTMLVideoElement.prototype.requestPictureInPicture =
    request as unknown as () => Promise<PictureInPictureWindow>;
  document.exitPictureInPicture = exit;
  return {
    request,
    exit,
    get current() {
      return current;
    },
  };
}

export function domException(name: string): Error {
  const e = new Error(name);
  e.name = name;
  return e;
}

export async function flush(): Promise<void> {
  await new Promise((r) => setTimeout(r, 0));
}

export async function nextFrame(): Promise<void> {
  await new Promise((r) => requestAnimationFrame(() => r(undefined)));
  await flush();
}
