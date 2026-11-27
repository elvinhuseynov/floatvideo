/**
 * Event-driven discovery of `<video>` elements.
 *
 * - One initial scan (light DOM plus open shadow roots), done once when idle.
 * - A MutationObserver that only looks at the added and removed nodes in
 *   each batch, never re-scanning the whole document.
 * - Capture-phase media events, which catch videos that start loading late.
 * - Lazy discovery of open shadow roots under the pointer (`discoverAt`).
 */

import type { SiteAdapter } from '../../adapters/types';
import { collectOpenShadowRoots, deepVideosFromPoint, isVideoElement } from './deepQuery';
import type { VideoRegistry } from './VideoRegistry';

const MEDIA_EVENTS = ['loadedmetadata', 'play', 'playing'] as const;

export interface VideoDetectorOptions {
  doc?: Document;
  adapter?: SiteAdapter;
  /** Max shadow roots to observe individually (bounds memory on huge pages). */
  maxShadowRoots?: number;
}

export class VideoDetector {
  private readonly doc: Document;
  private readonly adapter: SiteAdapter | undefined;
  private readonly maxShadowRoots: number;
  private readonly observers: MutationObserver[] = [];
  private readonly observedRoots = new WeakSet<Node>();
  private observedRootCount = 0;
  private pruneScheduled = false;
  private started = false;
  private unsubscribeNavigate: (() => void) | null = null;
  private idleHandle: number | null = null;

  constructor(
    private readonly registry: VideoRegistry,
    options: VideoDetectorOptions = {},
  ) {
    this.doc = options.doc ?? document;
    this.adapter = options.adapter;
    this.maxShadowRoots = options.maxShadowRoots ?? 200;
  }

  start(): void {
    if (this.started) return;
    this.started = true;

    // Light-DOM videos are cheap to find and needed immediately.
    this.doc.querySelectorAll('video').forEach((v) => this.registry.add(v));
    this.observeRoot(this.doc);

    for (const type of MEDIA_EVENTS) {
      this.doc.addEventListener(type, this.onMediaEvent, { capture: true, passive: true });
    }

    // The shadow-root sweep walks the whole tree once, so defer it to idle time.
    const win = this.doc.defaultView;
    const sweep = () => {
      this.idleHandle = null;
      if (this.started) this.scanShadowRoots(this.doc);
    };
    if (win && typeof win.requestIdleCallback === 'function') {
      this.idleHandle = win.requestIdleCallback(sweep, { timeout: 2000 });
    } else {
      setTimeout(sweep, 0);
    }

    this.unsubscribeNavigate = this.adapter?.onNavigate?.(this.doc, this.rescan) ?? null;
  }

  stop(): void {
    if (!this.started) return;
    this.started = false;
    for (const o of this.observers) o.disconnect();
    this.observers.length = 0;
    for (const type of MEDIA_EVENTS) {
      this.doc.removeEventListener(type, this.onMediaEvent, { capture: true });
    }
    this.unsubscribeNavigate?.();
    this.unsubscribeNavigate = null;
    if (this.idleHandle !== null) this.doc.defaultView?.cancelIdleCallback?.(this.idleHandle);
    this.idleHandle = null;
  }

  /** Re-validate after SPA navigation or element replacement. */
  readonly rescan = (): void => {
    if (!this.started) return;
    this.registry.prune();
    this.doc.querySelectorAll('video').forEach((v) => this.registry.add(v));
  };

  /** Look for (shadow-DOM) videos under a viewport point. Returns videos found there. */
  discoverAt(x: number, y: number): HTMLVideoElement[] {
    if (!this.started) return [];
    const videos = deepVideosFromPoint(this.doc, x, y, (root) => this.observeShadowRoot(root));
    for (const v of videos) this.registry.add(v);
    return videos;
  }

  /** Register an open shadow root and the videos already in it. */
  observeShadowRoot(root: ShadowRoot): void {
    if (this.observedRoots.has(root)) return;
    if (this.observedRootCount >= this.maxShadowRoots) return;
    root.querySelectorAll('video').forEach((v) => this.registry.add(v));
    this.observeRoot(root);
    this.observedRootCount++;
  }

  private scanShadowRoots(root: Document | ShadowRoot | Element): void {
    for (const shadow of collectOpenShadowRoots(root, this.maxShadowRoots)) {
      this.observeShadowRoot(shadow);
    }
  }

  private observeRoot(root: Document | ShadowRoot): void {
    if (this.observedRoots.has(root)) return;
    this.observedRoots.add(root);
    const win = this.doc.defaultView ?? window;
    const observer = new win.MutationObserver(this.onMutations);
    observer.observe(root, { childList: true, subtree: true });
    this.observers.push(observer);
  }

  private readonly onMutations = (records: MutationRecord[]): void => {
    let removed = false;
    for (const record of records) {
      if (record.removedNodes.length > 0) removed = true;
      record.addedNodes.forEach((node) => {
        if (node.nodeType !== 1) return;
        const el = node as Element;
        if (isVideoElement(el)) {
          this.registry.add(el);
        } else if (el.firstElementChild) {
          // Scoped to the inserted subtree only.
          el.querySelectorAll('video').forEach((v) => this.registry.add(v));
        }
        if (el.shadowRoot) this.observeShadowRoot(el.shadowRoot);
      });
    }
    if (removed) this.schedulePrune();
  };

  private schedulePrune(): void {
    if (this.pruneScheduled) return;
    this.pruneScheduled = true;
    // Defer so that a node moved within the same task (removed, then re-added) survives.
    queueMicrotask(() => {
      this.pruneScheduled = false;
      this.registry.prune();
    });
  }

  private readonly onMediaEvent = (event: Event): void => {
    const target = event.composedPath?.()[0] ?? event.target;
    if (isVideoElement(target)) this.registry.add(target);
  };
}
