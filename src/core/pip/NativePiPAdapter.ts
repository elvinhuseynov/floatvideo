import type { PiPAdapter, SupportCheck } from './types';

/** Standard `HTMLVideoElement.requestPictureInPicture()`; the video stays in place. */
export class NativePiPAdapter implements PiPAdapter {
  readonly mode = 'native' as const;

  constructor(private readonly doc: Document = document) {}

  check(video: HTMLVideoElement): SupportCheck {
    if (
      typeof video.requestPictureInPicture !== 'function' ||
      !('pictureInPictureEnabled' in this.doc)
    ) {
      return { ok: false, error: 'not-supported' };
    }
    if (!this.doc.pictureInPictureEnabled) return { ok: false, error: 'blocked' };
    if (video.disablePictureInPicture) return { ok: false, error: 'disabled-by-site' };
    if (video.readyState === 0) return { ok: false, error: 'not-ready' };
    return { ok: true };
  }

  async enter(video: HTMLVideoElement): Promise<void> {
    await video.requestPictureInPicture();
  }

  async exit(): Promise<void> {
    if (this.doc.pictureInPictureElement) await this.doc.exitPictureInPicture();
  }

  activeVideo(): HTMLVideoElement | null {
    const el = this.doc.pictureInPictureElement;
    return el && el.localName === 'video' ? (el as HTMLVideoElement) : null;
  }
}
