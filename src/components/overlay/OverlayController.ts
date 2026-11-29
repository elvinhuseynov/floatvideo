/**
 * The Opera GX–style hover button.
 *
 * Exactly one host element per frame, attached to <html> outside any player,
 * so it never affects page layout. It is shown in the top layer (manual
 * popover) so it stays above fullscreen players, with a z-index fallback.
 * Only the button itself receives pointer events.
 */

import type { SiteAdapter } from '../../adapters/types';
import { pickBest, rankVideos } from '../../core/detection/VideoCandidateRanker';
import type { VideoDetector } from '../../core/detection/VideoDetector';
import type { VideoRegistry } from '../../core/detection/VideoRegistry';
import type { PiPResult } from '../../core/pip/types';
import type { OverlaySettings } from '../../core/storage/settings';
import { createPipIcon } from './icon';
import { HOST_STYLE, OVERLAY_CSS } from './overlayStyles';

export const HOST_TAG = 'floatvideo-ui';
export const MIN_BUTTON_VIDEO_WIDTH = 160;
export const MIN_BUTTON_VIDEO_HEIGHT = 90;
const EDGE_MARGIN = 12;
const IDLE_HIDE_MS = 2500;
const LEAVE_HIDE_MS = 250;
const SHADOW_DISCOVERY_INTERVAL_MS = 300;
const ALWAYS_RECOMPUTE_MS = 500;
const TOAST_MS = 3500;
const PROMPT_MS = 10_000;

const LABEL_POP_OUT = 'Pop out video';
const LABEL_RETURN = 'Return video to page';

export interface OverlayControllerOptions {
  doc?: Document;
  registry: VideoRegistry;
  detector?: VideoDetector;
  adapter?: SiteAdapter;
  settings: OverlaySettings;
  /** Returns the video currently floating in this frame, if any. */
  activeVideo: () => HTMLVideoElement | null;
  /** Called on button click (a real user gesture). */
  onActivate: (video: HTMLVideoElement) => Promise<PiPResult>;
}

interface Rect {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

function contains(rect: Rect, x: number, y: number): boolean {
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

export class OverlayController {
  private readonly doc: Document;
  private readonly win: Window & typeof globalThis;
  private readonly registry: VideoRegistry;
  private readonly detector: VideoDetector | undefined;
  private readonly adapter: SiteAdapter | undefined;
  private readonly activeVideo: () => HTMLVideoElement | null;
  private readonly onActivate: (video: HTMLVideoElement) => Promise<PiPResult>;
  private settings: OverlaySettings;

  private host: HTMLElement | null = null;
  private root: HTMLElement | null = null;
  private button: HTMLButtonElement | null = null;
  private tip: HTMLElement | null = null;
  private prompt: HTMLElement | null = null;
  private promptAction: HTMLButtonElement | null = null;
  private toast: HTMLElement | null = null;
  private usesPopover = false;

  /** Video the button is currently attached to. */
  private target: HTMLVideoElement | null = null;
  private hovered: HTMLVideoElement | null = null;
  private focused: HTMLVideoElement | null = null;
  private alwaysTarget: HTMLVideoElement | null = null;
  private promptVideo: HTMLVideoElement | null = null;
  private pointer: { x: number; y: number } | null = null;
  private pointerOverButton = false;
  /** Hidden after pointer inactivity; cleared by the next real pointer movement. */
  private idleHidden = false;
  private rafId: number | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private leaveTimer: ReturnType<typeof setTimeout> | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private promptTimer: ReturnType<typeof setTimeout> | null = null;
  private lastDiscovery = 0;
  private lastAlwaysCompute = 0;
  private resizeObserver: ResizeObserver | null = null;
  private unsubscribeRegistry: (() => void) | null = null;
  private mounted = false;

  constructor(options: OverlayControllerOptions) {
    this.doc = options.doc ?? document;
    this.win = (this.doc.defaultView ?? window) as Window & typeof globalThis;
    this.registry = options.registry;
    this.detector = options.detector;
    this.adapter = options.adapter;
    this.settings = { ...options.settings };
    this.activeVideo = options.activeVideo;
    this.onActivate = options.onActivate;
  }

  get isMounted(): boolean {
    return this.mounted;
  }

  /** The element currently showing the button, for tests and diagnostics. */
  get currentTarget(): HTMLVideoElement | null {
    return this.isButtonVisible() ? this.target : null;
  }

  mount(): void {
    if (this.mounted) return;
    // Never create a second host, even if another copy of the script ran.
    this.doc.querySelectorAll(HOST_TAG).forEach((el) => el.remove());
    this.mounted = true;
    this.buildDom();

    const opts = { capture: true, passive: true } as const;
    this.win.addEventListener('pointermove', this.onPointerMove, opts);
    this.win.addEventListener('pointerdown', this.onPointerDown, opts);
    this.win.addEventListener('scroll', this.onViewportChange, opts);
    this.win.addEventListener('resize', this.onViewportChange, { passive: true });
    this.doc.addEventListener('pointerout', this.onPointerOut, opts);
    this.doc.addEventListener('focusin', this.onFocusIn, true);
    this.doc.addEventListener('fullscreenchange', this.onFullscreenChange);
    this.doc.addEventListener('enterpictureinpicture', this.onPipChange, true);
    this.doc.addEventListener('leavepictureinpicture', this.onPipChange, true);
    this.doc.addEventListener('play', this.onPlaybackChange, true);
    this.doc.addEventListener('pause', this.onPlaybackChange, true);

    if (typeof this.win.ResizeObserver === 'function') {
      this.resizeObserver = new this.win.ResizeObserver(() => this.scheduleUpdate());
    }
    this.unsubscribeRegistry = this.registry.subscribe((event) => {
      if (event.type === 'removed') this.forget(event.video);
      else this.scheduleUpdate();
    });
    this.scheduleUpdate();
  }

  destroy(): void {
    if (!this.mounted) return;
    this.mounted = false;
    const opts = { capture: true } as const;
    this.win.removeEventListener('pointermove', this.onPointerMove, opts);
    this.win.removeEventListener('pointerdown', this.onPointerDown, opts);
    this.win.removeEventListener('scroll', this.onViewportChange, opts);
    this.win.removeEventListener('resize', this.onViewportChange);
    this.doc.removeEventListener('pointerout', this.onPointerOut, opts);
    this.doc.removeEventListener('focusin', this.onFocusIn, true);
    this.doc.removeEventListener('fullscreenchange', this.onFullscreenChange);
    this.doc.removeEventListener('enterpictureinpicture', this.onPipChange, true);
    this.doc.removeEventListener('leavepictureinpicture', this.onPipChange, true);
    this.doc.removeEventListener('play', this.onPlaybackChange, true);
    this.doc.removeEventListener('pause', this.onPlaybackChange, true);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.unsubscribeRegistry?.();
    this.unsubscribeRegistry = null;
    for (const t of [this.idleTimer, this.leaveTimer, this.toastTimer, this.promptTimer]) {
      if (t) clearTimeout(t);
    }
    if (this.rafId !== null) this.win.cancelAnimationFrame(this.rafId);
    this.rafId = null;
    this.host?.remove();
    this.host = this.root = this.button = this.tip = this.prompt = this.toast = null;
    this.promptAction = null;
    this.target = this.hovered = this.focused = this.alwaysTarget = this.promptVideo = null;
  }

  updateSettings(settings: OverlaySettings): void {
    this.settings = { ...settings };
    this.applySettings();
    this.lastAlwaysCompute = 0;
    this.scheduleUpdate();
  }

  /**
   * Shows an in-page "Click to pop out" prompt over `video`. Used when the
   * browser refused a request from the popup or shortcut for lack of a user
   * gesture: the user's click on this prompt is a genuine gesture.
   */
  showActivationPrompt(video: HTMLVideoElement): void {
    if (!this.mounted || !this.prompt) return;
    this.promptVideo = video;
    this.prompt.setAttribute('data-visible', '');
    this.host?.setAttribute('data-prompt', '');
    this.positionFloating(this.prompt, video, 'center');
    this.promptAction?.focus({ preventScroll: true });
    if (this.promptTimer) clearTimeout(this.promptTimer);
    this.promptTimer = setTimeout(() => this.hidePrompt(), PROMPT_MS);
  }

  /** Brief message near the video (e.g. "This website has turned off pop-out"). */
  showMessage(video: HTMLVideoElement | null, text: string): void {
    if (!this.mounted || !this.toast) return;
    this.toast.textContent = text;
    this.toast.setAttribute('data-visible', '');
    const anchor = video ?? this.target;
    if (anchor) this.positionFloating(this.toast, anchor, 'top');
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast?.removeAttribute('data-visible'), TOAST_MS);
  }

  // ---------------------------------------------------------------- DOM

  private buildDom(): void {
    const doc = this.doc;
    const host = doc.createElement(HOST_TAG);
    host.setAttribute('style', HOST_STYLE);
    host.setAttribute('data-floatvideo', '');
    host.setAttribute('data-state', 'hidden');
    const shadow = host.attachShadow({ mode: 'closed' });

    const style = doc.createElement('style');
    style.textContent = OVERLAY_CSS;

    const root = doc.createElement('div');
    root.className = 'root';

    const button = doc.createElement('button');
    button.type = 'button';
    button.className = 'btn';
    button.setAttribute('aria-label', LABEL_POP_OUT);
    button.append(createPipIcon(doc));
    const tip = doc.createElement('span');
    tip.className = 'tip';
    tip.setAttribute('aria-hidden', 'true');
    tip.textContent = LABEL_POP_OUT;
    button.append(tip);

    // Keep the click away from page handlers (players often toggle play on click).
    for (const type of [
      'pointerdown',
      'pointerup',
      'mousedown',
      'mouseup',
      'dblclick',
      'contextmenu',
    ]) {
      button.addEventListener(type, (e) => e.stopPropagation());
    }
    button.addEventListener('click', this.onButtonClick);
    button.addEventListener('keydown', this.onButtonKeyDown);
    button.addEventListener('pointerenter', () => {
      this.pointerOverButton = true;
      this.clearHideTimers();
    });
    button.addEventListener('pointerleave', () => {
      this.pointerOverButton = false;
      this.scheduleUpdate();
    });
    button.addEventListener('blur', () => this.scheduleUpdate());

    const prompt = doc.createElement('div');
    prompt.className = 'prompt';
    prompt.setAttribute('role', 'dialog');
    prompt.setAttribute('aria-label', 'FloatVideo');
    const promptAction = doc.createElement('button');
    promptAction.type = 'button';
    promptAction.className = 'prompt-action';
    promptAction.append(createPipIcon(doc), doc.createTextNode('Click to pop out video'));
    const promptClose = doc.createElement('button');
    promptClose.type = 'button';
    promptClose.className = 'prompt-close';
    promptClose.setAttribute('aria-label', 'Dismiss');
    promptClose.textContent = '×';
    prompt.append(promptAction, promptClose);
    for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick']) {
      prompt.addEventListener(type, (e) => e.stopPropagation());
    }
    promptAction.addEventListener('click', this.onPromptClick);
    promptClose.addEventListener('click', () => this.hidePrompt());
    prompt.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        this.hidePrompt();
      }
    });

    const toast = doc.createElement('div');
    toast.className = 'toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');

    root.append(button, prompt, toast);
    shadow.append(style, root);
    (doc.documentElement ?? doc.body).append(host);

    this.host = host;
    this.root = root;
    this.button = button;
    this.tip = tip;
    this.prompt = prompt;
    this.promptAction = promptAction;
    this.toast = toast;
    this.applySettings();
    this.enterTopLayer();
  }

  private enterTopLayer(): void {
    const host = this.host;
    if (!host) return;
    if (typeof host.showPopover === 'function') {
      try {
        host.setAttribute('popover', 'manual');
        host.showPopover();
        this.usesPopover = true;
        return;
      } catch {
        host.removeAttribute('popover');
      }
    }
    this.usesPopover = false;
  }

  /** Re-insert into the top layer so the host stacks above a new fullscreen element. */
  private readonly onFullscreenChange = (): void => {
    const host = this.host;
    if (!host) return;
    if (this.usesPopover) {
      try {
        if (host.matches(':popover-open')) host.hidePopover();
        host.showPopover();
      } catch {
        /* ignore: stays at its previous stacking position */
      }
    } else {
      // Without popover support, the host must live inside the fullscreen element.
      const fs = this.doc.fullscreenElement;
      const parent = fs && fs.localName !== 'video' ? fs : this.doc.documentElement;
      if (host.parentNode !== parent) parent.append(host);
    }
    this.scheduleUpdate();
  };

  private applySettings(): void {
    const root = this.root;
    if (!root) return;
    root.setAttribute('data-size', this.settings.size);
    root.setAttribute('data-position', this.settings.position);
    root.setAttribute('data-animations', this.settings.animations ? 'on' : 'off');
    root.style.setProperty('--fv-opacity', String(this.settings.opacity));
  }

  // ------------------------------------------------------------- Events

  private readonly onPointerMove = (event: PointerEvent): void => {
    this.pointer = { x: event.clientX, y: event.clientY };
    this.idleHidden = false;
    this.scheduleUpdate();
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    this.pointer = { x: event.clientX, y: event.clientY };
    this.idleHidden = false;
    const video = this.videoAt(event.clientX, event.clientY);
    if (video) this.registry.noteInteraction(video);
    this.scheduleUpdate();
  };

  private readonly onPointerOut = (event: PointerEvent): void => {
    // relatedTarget === null: the pointer left the window/frame.
    if (event.relatedTarget === null) {
      this.pointer = null;
      this.scheduleUpdate();
    }
  };

  private readonly onViewportChange = (): void => {
    this.lastAlwaysCompute = 0;
    this.scheduleUpdate();
  };

  private readonly onPipChange = (): void => {
    this.lastAlwaysCompute = 0;
    this.scheduleUpdate();
  };

  private readonly onPlaybackChange = (): void => {
    if (this.settings.visibility === 'always') {
      this.lastAlwaysCompute = 0;
      this.scheduleUpdate();
    }
  };

  private readonly onFocusIn = (event: FocusEvent): void => {
    const el = event.composedPath?.()[0] ?? event.target;
    if (!(el instanceof this.win.Element) || this.host?.contains(el) || el === this.host) return;
    // Only keyboard focus counts. A click (or a player focusing itself, as many do
    // in full screen) would otherwise keep the button up until focus moves away.
    this.focused = isKeyboardFocus(el) ? this.videoForFocusedElement(el) : null;
    this.scheduleUpdate();
  };

  private readonly onButtonClick = (event: MouseEvent): void => {
    event.preventDefault();
    event.stopPropagation();
    const video = this.target;
    if (!video) {
      console.warn('[FloatVideo] Button clicked, but it is not attached to a video.');
      return;
    }
    this.registry.noteInteraction(video);
    void this.onActivate(video).then((result) => {
      if (!result.ok) {
        console.warn(`[FloatVideo] Pop-out failed: ${result.error}. ${result.message}`);
        // A refusal right after a real click is unexpected, so say so plainly.
        this.showMessage(
          video,
          result.error === 'needs-user-gesture'
            ? 'Chrome blocked the pop-out. Click the button once more.'
            : result.message,
        );
      }
      this.scheduleUpdate();
    });
  };

  private readonly onButtonKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      this.button?.blur();
      this.focused = null;
      this.hideButton();
    }
  };

  private readonly onPromptClick = (event: MouseEvent): void => {
    event.preventDefault();
    const video = this.promptVideo;
    this.hidePrompt();
    if (!video || !video.isConnected) return;
    void this.onActivate(video).then((result) => {
      if (!result.ok) this.showMessage(video, result.message);
    });
  };

  // -------------------------------------------------------------- Logic

  private scheduleUpdate(): void {
    if (!this.mounted || this.rafId !== null) return;
    this.rafId = this.win.requestAnimationFrame(() => {
      this.rafId = null;
      this.update();
    });
  }

  private eligibleForButton(video: HTMLVideoElement, rect: Rect): boolean {
    if (!video.isConnected) return false;
    if (rect.width < MIN_BUTTON_VIDEO_WIDTH || rect.height < MIN_BUTTON_VIDEO_HEIGHT) return false;
    if (this.adapter?.isIgnored?.(video)) return false;
    return true;
  }

  /** Smallest eligible registered video under the point (most specific match). */
  private videoAt(x: number, y: number): HTMLVideoElement | null {
    let best: HTMLVideoElement | null = null;
    let bestArea = Infinity;
    for (const video of this.registry.possiblyVisible()) {
      const rect = video.getBoundingClientRect();
      if (!contains(rect, x, y) || !this.eligibleForButton(video, rect)) continue;
      const area = rect.width * rect.height;
      if (area < bestArea) {
        best = video;
        bestArea = area;
      }
    }
    return best;
  }

  private videoForFocusedElement(el: Element): HTMLVideoElement | null {
    for (const video of this.registry.possiblyVisible()) {
      if (video === el) return video;
      const videoRect = video.getBoundingClientRect();
      const videoArea = videoRect.width * videoRect.height;
      let ancestor = video.parentElement;
      for (let i = 0; ancestor && i < 4; i++, ancestor = ancestor.parentElement) {
        const r = ancestor.getBoundingClientRect();
        // Stop climbing once the ancestor is clearly larger than the player.
        if (videoArea > 0 && r.width * r.height > videoArea * 2.5) break;
        if (ancestor.contains(el)) return video;
      }
    }
    return null;
  }

  private update(): void {
    if (!this.mounted || !this.button) return;
    if (this.host && !this.host.isConnected) {
      if (this.doc.querySelector(HOST_TAG)) {
        // A newer copy of FloatVideo (e.g. after an extension update) took over.
        this.destroy();
        return;
      }
      // The page re-rendered and dropped our host: put it back.
      (this.doc.documentElement ?? this.doc.body).append(this.host);
      this.enterTopLayer();
    }
    const now = Date.now();

    // Hover target.
    let hovered: HTMLVideoElement | null = null;
    if (this.pointer && !this.idleHidden) {
      const { x, y } = this.pointer;
      hovered = this.videoAt(x, y);
      if (!hovered && this.detector && now - this.lastDiscovery > SHADOW_DISCOVERY_INTERVAL_MS) {
        // Maybe a video inside an open shadow root we have not seen yet.
        this.lastDiscovery = now;
        if (this.detector.discoverAt(x, y).length > 0) hovered = this.videoAt(x, y);
      }
      if (hovered) this.registry.noteInteraction(hovered, now);
    }

    if (hovered) {
      if (hovered !== this.hovered) this.hovered = hovered;
      this.clearHideTimers();
      if (this.settings.visibility === 'hover') {
        this.idleTimer = setTimeout(() => {
          this.idleTimer = null;
          if (!this.pointerOverButton && !this.buttonHasFocus()) {
            this.idleHidden = true;
            this.hovered = null;
            this.scheduleUpdate();
          }
        }, IDLE_HIDE_MS);
      }
    } else if (this.hovered && !this.pointerOverButton) {
      // Small grace period so moving onto the button (or a gap) doesn't flicker.
      if (!this.leaveTimer) {
        this.leaveTimer = setTimeout(() => {
          this.leaveTimer = null;
          if (!this.pointerOverButton) {
            this.hovered = null;
            this.scheduleUpdate();
          }
        }, LEAVE_HIDE_MS);
      }
    }

    if (
      this.settings.visibility === 'always' &&
      now - this.lastAlwaysCompute > ALWAYS_RECOMPUTE_MS
    ) {
      this.lastAlwaysCompute = now;
      this.alwaysTarget = this.computeAlwaysTarget();
    }

    const candidate =
      (this.pointerOverButton || this.buttonHasFocus() ? this.target : null) ??
      this.hovered ??
      (this.focused && this.focused.isConnected ? this.focused : null) ??
      (this.settings.visibility === 'always' ? this.alwaysTarget : null);

    if (!candidate || !this.settings.enabled || this.hiddenForFullscreen()) {
      this.hideButton();
      return;
    }
    this.showButtonFor(candidate);
  }

  private computeAlwaysTarget(): HTMLVideoElement | null {
    const ranked = rankVideos(this.registry.possiblyVisible(), {
      registry: this.registry,
      ...(this.adapter ? { adapter: this.adapter } : {}),
    }).filter((c) => c.signals.visibleRatio > 0.2);
    const best = pickBest(ranked);
    if (!best) return null;
    return this.eligibleForButton(best.video, best.video.getBoundingClientRect())
      ? best.video
      : null;
  }

  private showButtonFor(video: HTMLVideoElement): void {
    const button = this.button!;
    if (this.target !== video) {
      if (this.target) this.resizeObserver?.unobserve(this.target);
      this.target = video;
      this.resizeObserver?.observe(video);
    }
    const rect = video.getBoundingClientRect();
    if (!this.eligibleForButton(video, rect) || !this.placeButton(rect)) {
      this.hideButton();
      return;
    }
    const floating = this.activeVideo() === video;
    const label = floating ? LABEL_RETURN : LABEL_POP_OUT;
    if (button.getAttribute('aria-label') !== label) {
      button.setAttribute('aria-label', label);
      if (this.tip) this.tip.textContent = label;
    }
    button.toggleAttribute('data-active', floating);
    if (!button.hasAttribute('data-visible')) {
      button.setAttribute('data-visible', '');
      // Mirrored on the host for diagnostics and browser tests (no page data involved).
      this.host?.setAttribute('data-state', 'visible');
    }
  }

  /** Positions the button inside the visible part of the video. Returns false if it doesn't fit. */
  private placeButton(rect: Rect): boolean {
    const button = this.button!;
    const vw = this.win.innerWidth;
    const vh = this.win.innerHeight;
    const w = button.offsetWidth || 46;
    const h = button.offsetHeight || 32;
    const visibleTop = Math.max(rect.top, 0);
    const top = visibleTop + EDGE_MARGIN;
    if (top + h > Math.min(rect.bottom, vh) - EDGE_MARGIN) return false;

    let left: number;
    switch (this.settings.position) {
      case 'top-left':
        left = Math.max(rect.left, 0) + EDGE_MARGIN;
        break;
      case 'top-right':
        left = Math.min(rect.right, vw) - EDGE_MARGIN - w;
        break;
      default: {
        const visibleLeft = Math.max(rect.left, 0);
        const visibleRight = Math.min(rect.right, vw);
        left = visibleLeft + (visibleRight - visibleLeft) / 2 - w / 2;
      }
    }
    left = Math.min(Math.max(left, 4), vw - w - 4);
    button.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
    return true;
  }

  private positionFloating(
    el: HTMLElement,
    video: HTMLVideoElement,
    where: 'center' | 'top',
  ): void {
    const rect = video.getBoundingClientRect();
    const vw = this.win.innerWidth;
    const vh = this.win.innerHeight;
    const w = el.offsetWidth || 260;
    const h = el.offsetHeight || 44;
    const cx = Math.max(rect.left, 0) + (Math.min(rect.right, vw) - Math.max(rect.left, 0)) / 2;
    let top =
      where === 'center'
        ? Math.max(rect.top, 0) + (Math.min(rect.bottom, vh) - Math.max(rect.top, 0)) / 2 - h / 2
        : Math.max(rect.top, 0) + EDGE_MARGIN + (this.button?.offsetHeight ?? 32) + 10;
    top = Math.min(Math.max(top, 8), vh - h - 8);
    const left = Math.min(Math.max(cx - w / 2, 8), vw - w - 8);
    el.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
  }

  private hideButton(): void {
    const button = this.button;
    if (!button) return;
    if (button.hasAttribute('data-visible')) {
      button.removeAttribute('data-visible');
      this.host?.setAttribute('data-state', 'hidden');
    }
    if (this.target) this.resizeObserver?.unobserve(this.target);
    this.target = null;
  }

  private hidePrompt(): void {
    if (this.promptTimer) clearTimeout(this.promptTimer);
    this.promptTimer = null;
    this.prompt?.removeAttribute('data-visible');
    this.host?.removeAttribute('data-prompt');
    this.promptVideo = null;
  }

  private isButtonVisible(): boolean {
    return this.button?.hasAttribute('data-visible') ?? false;
  }

  /** In full screen the whole screen is the video, so hovering alone would keep showing the button. */
  private hiddenForFullscreen(): boolean {
    return !this.settings.showInFullscreen && (this.doc.fullscreenElement ?? null) !== null;
  }

  private buttonHasFocus(): boolean {
    // Focus inside a closed shadow root is visible on the host from outside.
    return this.host !== null && this.doc.activeElement === this.host && this.button !== null;
  }

  private clearHideTimers(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    if (this.leaveTimer) clearTimeout(this.leaveTimer);
    this.idleTimer = this.leaveTimer = null;
  }

  private forget(video: HTMLVideoElement): void {
    if (this.hovered === video) this.hovered = null;
    if (this.focused === video) this.focused = null;
    if (this.alwaysTarget === video) this.alwaysTarget = null;
    if (this.promptVideo === video) this.hidePrompt();
    if (this.target === video) this.hideButton();
    this.scheduleUpdate();
  }
}

function isKeyboardFocus(el: Element): boolean {
  try {
    return el.matches(':focus-visible');
  } catch {
    // Selector unsupported: keep the old behavior rather than hide keyboard access.
    return true;
  }
}
