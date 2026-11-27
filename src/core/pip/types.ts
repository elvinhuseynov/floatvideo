/**
 * Common contract for pop-out implementations. Milestone 1 ships the native
 * PiP adapter; the Document PiP "enhanced player" (Milestone 3) will implement
 * the same interface.
 */

export type PiPMode = 'native';

export type PiPErrorCode =
  /** No eligible video on the page. */
  | 'no-video'
  /** Browser lacks the API. */
  | 'not-supported'
  /** The site set `disablePictureInPicture` on this video. Respected. */
  | 'disabled-by-site'
  /** Permissions Policy or browser settings block PiP in this frame. */
  | 'blocked'
  /** The video has no metadata yet (readyState 0). */
  | 'not-ready'
  /** The browser requires a fresh user click. */
  | 'needs-user-gesture'
  /** The user disabled FloatVideo for this site. */
  | 'site-disabled'
  | 'unknown';

export type PiPResult =
  { ok: true; action: 'entered' | 'exited' } | { ok: false; error: PiPErrorCode; message: string };

export type SupportCheck = { ok: true } | { ok: false; error: PiPErrorCode };

export interface PiPAdapter {
  readonly mode: PiPMode;
  check(video: HTMLVideoElement): SupportCheck;
  enter(video: HTMLVideoElement): Promise<void>;
  exit(): Promise<void>;
  activeVideo(): HTMLVideoElement | null;
}

export const ERROR_MESSAGES: Record<PiPErrorCode, string> = {
  'no-video': 'No video found on this page.',
  'not-supported': "This browser doesn't support Picture-in-Picture for this video.",
  'disabled-by-site': 'This website has turned off pop-out for this video.',
  blocked: 'Picture-in-Picture is blocked on this page by the website or browser settings.',
  'not-ready': 'The video is still loading. Try again in a moment.',
  'needs-user-gesture': 'Chrome needs a click on the page to pop out the video.',
  'site-disabled': 'FloatVideo is turned off for this website.',
  unknown: 'The video could not be popped out.',
};
