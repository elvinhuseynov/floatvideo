import { ERROR_MESSAGES, type PiPAdapter, type PiPErrorCode, type PiPResult } from './types';

export function failure(error: PiPErrorCode, detail?: string): PiPResult {
  return { ok: false, error, message: detail ?? ERROR_MESSAGES[error] };
}

/** Maps DOMExceptions from the PiP APIs to stable error codes. */
export function mapPiPError(error: unknown): PiPErrorCode {
  const name =
    typeof error === 'object' && error !== null ? (error as { name?: unknown }).name : undefined;
  switch (name) {
    case 'NotAllowedError':
      return 'needs-user-gesture';
    case 'InvalidStateError':
      return 'not-ready';
    case 'NotSupportedError':
      return 'not-supported';
    case 'SecurityError':
      return 'blocked';
    default:
      return 'unknown';
  }
}

export interface PiPControllerOptions {
  adapter: PiPAdapter;
  doc?: Document;
  /** Called whenever this frame enters or leaves PiP. */
  onStateChange?: (active: boolean, video: HTMLVideoElement | null) => void;
}

/**
 * Entry point for all pop-out requests in a frame. Never throws: every
 * outcome is reported as a `PiPResult`.
 */
export class PictureInPictureController {
  private readonly adapter: PiPAdapter;
  private readonly doc: Document;
  private readonly onStateChange: PiPControllerOptions['onStateChange'];
  private pending: Promise<PiPResult> | null = null;

  constructor(options: PiPControllerOptions) {
    this.adapter = options.adapter;
    this.doc = options.doc ?? document;
    this.onStateChange = options.onStateChange;
    this.doc.addEventListener('enterpictureinpicture', this.onEnter, true);
    this.doc.addEventListener('leavepictureinpicture', this.onLeave, true);
  }

  get mode() {
    return this.adapter.mode;
  }

  isActive(): boolean {
    return this.adapter.activeVideo() !== null;
  }

  activeVideo(): HTMLVideoElement | null {
    return this.adapter.activeVideo();
  }

  /** Pops `video` out, or returns it if it is already floating. */
  toggle(video: HTMLVideoElement | null): Promise<PiPResult> {
    const active = this.adapter.activeVideo();
    if (active && (video === null || video === active)) return this.exit();
    return this.enter(video);
  }

  enter(video: HTMLVideoElement | null): Promise<PiPResult> {
    if (this.pending) return this.pending;
    this.pending = this.doEnter(video).finally(() => {
      this.pending = null;
    });
    return this.pending;
  }

  async exit(): Promise<PiPResult> {
    try {
      await this.adapter.exit();
      return { ok: true, action: 'exited' };
    } catch (error) {
      return failure(mapPiPError(error));
    }
  }

  destroy(): void {
    this.doc.removeEventListener('enterpictureinpicture', this.onEnter, true);
    this.doc.removeEventListener('leavepictureinpicture', this.onLeave, true);
  }

  private async doEnter(video: HTMLVideoElement | null): Promise<PiPResult> {
    if (!video) return failure('no-video');
    const check = this.adapter.check(video);
    if (!check.ok) {
      console.warn(`[FloatVideo] Pop-out not attempted: ${check.error}`);
      return failure(check.error);
    }
    try {
      await this.adapter.enter(video);
      return { ok: true, action: 'entered' };
    } catch (error) {
      const name = (error as { name?: string } | null)?.name ?? 'Error';
      const message = (error as { message?: string } | null)?.message ?? String(error);
      console.warn(`[FloatVideo] Chrome refused Picture-in-Picture (${name}): ${message}`);
      return failure(mapPiPError(error));
    }
  }

  private readonly onEnter = (event: Event): void => {
    const target = event.target as HTMLVideoElement | null;
    this.onStateChange?.(true, target && target.localName === 'video' ? target : null);
  };

  private readonly onLeave = (): void => {
    this.onStateChange?.(false, null);
  };
}
