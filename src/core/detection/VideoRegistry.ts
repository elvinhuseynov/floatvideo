/**
 * The set of `<video>` elements FloatVideo knows about in this frame.
 *
 * Tracks viewport visibility with an IntersectionObserver (when available) so
 * hover hit-testing only has to consider on-screen videos, and records the
 * last user interaction per video for ranking.
 */

export type RegistryEvent =
  { type: 'added'; video: HTMLVideoElement } | { type: 'removed'; video: HTMLVideoElement };

export class VideoRegistry {
  private readonly videos = new Set<HTMLVideoElement>();
  private readonly ratios = new WeakMap<HTMLVideoElement, number>();
  private readonly interactions = new WeakMap<HTMLVideoElement, number>();
  private readonly listeners = new Set<(event: RegistryEvent) => void>();
  private readonly io: IntersectionObserver | null;

  constructor(win: Window & typeof globalThis = window) {
    this.io =
      typeof win.IntersectionObserver === 'function'
        ? new win.IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                this.ratios.set(entry.target as HTMLVideoElement, entry.intersectionRatio);
              }
            },
            { threshold: [0, 0.25, 0.5, 0.75, 1] },
          )
        : null;
  }

  get size(): number {
    return this.videos.size;
  }

  has(video: HTMLVideoElement): boolean {
    return this.videos.has(video);
  }

  add(video: HTMLVideoElement): boolean {
    if (this.videos.has(video) || !video.isConnected) return false;
    this.videos.add(video);
    this.io?.observe(video);
    this.emit({ type: 'added', video });
    return true;
  }

  remove(video: HTMLVideoElement): boolean {
    if (!this.videos.delete(video)) return false;
    this.io?.unobserve(video);
    this.ratios.delete(video);
    this.emit({ type: 'removed', video });
    return true;
  }

  /** Drop videos that were removed from the DOM. Cheap: the registry is small. */
  prune(): void {
    for (const video of Array.from(this.videos)) {
      if (!video.isConnected) this.remove(video);
    }
  }

  all(): HTMLVideoElement[] {
    return Array.from(this.videos);
  }

  /**
   * Videos that may be on screen. Without IntersectionObserver data yet, a
   * video counts as possibly visible.
   */
  possiblyVisible(): HTMLVideoElement[] {
    return this.all().filter((v) => (this.ratios.get(v) ?? 1) > 0);
  }

  /** Last known intersection ratio, or `undefined` if not observed yet. */
  intersectionRatio(video: HTMLVideoElement): number | undefined {
    return this.ratios.get(video);
  }

  noteInteraction(video: HTMLVideoElement, at = Date.now()): void {
    if (this.videos.has(video)) this.interactions.set(video, at);
  }

  lastInteraction(video: HTMLVideoElement): number | undefined {
    return this.interactions.get(video);
  }

  subscribe(cb: (event: RegistryEvent) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  destroy(): void {
    this.io?.disconnect();
    this.videos.clear();
    this.listeners.clear();
  }

  private emit(event: RegistryEvent): void {
    for (const cb of this.listeners) {
      try {
        cb(event);
      } catch (error) {
        console.error('[FloatVideo] registry listener failed', error);
      }
    }
  }
}
