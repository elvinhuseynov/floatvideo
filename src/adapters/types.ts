/**
 * Optional per-site tweaks. Generic detection works everywhere; adapters only
 * refine it for sites with well-known player structures.
 */
export interface SiteAdapter {
  readonly id: string;
  matches(hostname: string): boolean;
  /** Videos that should never get a button or be auto-selected (e.g. hover previews). */
  isIgnored?(video: HTMLVideoElement): boolean;
  /** Heuristic only. Never claimed to be accurate. */
  isLikelyAd?(video: HTMLVideoElement): boolean;
  /** The site's main player video, if it can be identified. */
  isPrimary?(video: HTMLVideoElement): boolean;
  /**
   * Subscribe to SPA navigations so detection can re-validate.
   * Returns an unsubscribe function.
   */
  onNavigate?(doc: Document, cb: () => void): () => void;
}
