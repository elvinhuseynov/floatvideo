/**
 * Everything FloatVideo runs inside a web page frame: detection, ranking,
 * the hover overlay and the PiP controller. Created by the content script
 * entrypoint; kept free of `chrome.*` calls except through `AgentHost` so it
 * can be tested in a plain DOM.
 */

import { adapterForHost, type SiteAdapter } from '../../adapters/SiteAdapterRegistry';
import { OverlayController } from '../../components/overlay/OverlayController';
import { pickBest, rankVideos } from '../detection/VideoCandidateRanker';
import { VideoDetector } from '../detection/VideoDetector';
import { VideoRegistry } from '../detection/VideoRegistry';
import { deepQueryVideos } from '../detection/deepQuery';
import type { AgentApi, FrameStatus } from '../messaging/agentApi';
import { NativePiPAdapter } from '../pip/NativePiPAdapter';
import { failure, PictureInPictureController } from '../pip/PictureInPictureController';
import type { PiPResult } from '../pip/types';
import { isSiteEnabled, type Settings } from '../storage/settings';

/** The side effects the agent needs from the extension runtime. */
export interface AgentHost {
  /** Whether the extension context is still valid (false after an update/reload). */
  isAlive(): boolean;
  reportPipState(active: boolean): void;
  subscribeSettings(cb: (settings: Settings) => void): () => void;
}

export class VideoAgent implements AgentApi {
  readonly version = 1 as const;
  private readonly doc: Document;
  private readonly hostname: string;
  private readonly adapter: SiteAdapter;
  private readonly registry: VideoRegistry;
  private readonly detector: VideoDetector;
  private readonly pip: PictureInPictureController;
  private overlay: OverlayController | null = null;
  private settings: Settings;
  private unsubscribeSettings: (() => void) | null = null;
  private running = false;
  private destroyed = false;

  constructor(
    private readonly host: AgentHost,
    settings: Settings,
    doc: Document = document,
  ) {
    this.doc = doc;
    this.hostname = doc.location?.hostname ?? '';
    this.adapter = adapterForHost(this.hostname);
    this.settings = settings;
    this.registry = new VideoRegistry((doc.defaultView ?? window) as Window & typeof globalThis);
    this.detector = new VideoDetector(this.registry, { doc, adapter: this.adapter });
    this.pip = new PictureInPictureController({
      adapter: new NativePiPAdapter(doc),
      doc,
      onStateChange: (active) => {
        if (this.host.isAlive()) this.host.reportPipState(active);
        else this.destroy();
      },
    });
    this.unsubscribeSettings = host.subscribeSettings((next) => this.applySettings(next));
    this.applySettings(settings);
  }

  isAlive(): boolean {
    return !this.destroyed && this.host.isAlive();
  }

  get siteEnabled(): boolean {
    return isSiteEnabled(this.settings, this.hostname);
  }

  /** Exposed for tests. */
  get overlayController(): OverlayController | null {
    return this.overlay;
  }

  status(): FrameStatus {
    const best = this.siteEnabled ? this.bestCandidate() : null;
    const video = best?.video ?? null;
    let blocker: FrameStatus['blocker'] = null;
    if (!this.siteEnabled) blocker = 'site-disabled';
    else if (!video) blocker = 'no-video';
    else if (this.pip.activeVideo() !== video) {
      const check = new NativePiPAdapter(this.doc).check(video);
      // 'not-ready' may resolve itself; only report hard blockers.
      if (!check.ok && check.error !== 'not-ready') blocker = check.error;
    }
    return {
      v: 1,
      hostname: this.hostname,
      isTopFrame: this.doc.defaultView === this.doc.defaultView?.top,
      siteEnabled: this.siteEnabled,
      pipActive: this.pip.isActive(),
      videoCount: this.registry.size,
      candidate:
        best && video
          ? {
              width: Math.round(best.signals.width),
              height: Math.round(best.signals.height),
              playing: !video.paused && !video.ended,
              muted: best.signals.muted,
              live: video.duration === Infinity,
              score: best.result.score,
              pipDisabledBySite: best.signals.pipDisabledBySite,
            }
          : null,
      blocker,
    };
  }

  async toggle(options: { promptOnGestureError?: boolean } = {}): Promise<PiPResult> {
    if (!this.isAlive()) {
      // Orphaned by an extension update/reload: clean up instead of acting.
      this.destroy();
      return failure('unknown', 'FloatVideo was updated. Reload the page to continue.');
    }
    if (this.pip.isActive()) return this.pip.exit();
    if (!this.siteEnabled) return failure('site-disabled');
    const video = this.bestCandidate()?.video ?? null;
    const result = await this.pip.enter(video);
    if (!result.ok && video) {
      if (result.error === 'needs-user-gesture' && options.promptOnGestureError) {
        this.ensureOverlay()?.showActivationPrompt(video);
      }
    }
    return result;
  }

  exit(): Promise<PiPResult> {
    return this.pip.exit();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stop();
    this.pip.destroy();
    this.unsubscribeSettings?.();
    this.unsubscribeSettings = null;
    this.registry.destroy();
  }

  private bestCandidate() {
    // User-initiated: refresh from the live DOM (incl. open shadow roots) first.
    this.registry.prune();
    for (const v of deepQueryVideos(this.doc)) this.registry.add(v);
    const ranked = rankVideos(this.registry.all(), {
      registry: this.registry,
      adapter: this.adapter,
    });
    return pickBest(ranked);
  }

  private applySettings(settings: Settings): void {
    if (this.destroyed) return;
    this.settings = settings;
    if (!this.siteEnabled) {
      this.stop();
      return;
    }
    this.start();
    if (settings.overlay.enabled) {
      if (this.overlay) this.overlay.updateSettings(settings.overlay);
      else this.ensureOverlay();
    } else {
      this.overlay?.destroy();
      this.overlay = null;
    }
  }

  private start(): void {
    if (this.running) return;
    this.running = true;
    this.detector.start();
  }

  private stop(): void {
    this.running = false;
    this.detector.stop();
    this.overlay?.destroy();
    this.overlay = null;
  }

  private ensureOverlay(): OverlayController | null {
    if (this.overlay) return this.overlay;
    if (!this.siteEnabled || !this.doc.documentElement) return null;
    this.overlay = new OverlayController({
      doc: this.doc,
      registry: this.registry,
      detector: this.detector,
      adapter: this.adapter,
      // With `overlay.enabled` false the hover button stays hidden, but one-off
      // activation prompts (after a refused popup/shortcut request) still work.
      settings: this.settings.overlay,
      activeVideo: () => this.pip.activeVideo(),
      onActivate: (video) => {
        if (!this.isAlive()) {
          this.destroy();
          return Promise.resolve(
            failure('unknown', 'FloatVideo was updated. Reload the page to continue.'),
          );
        }
        return this.pip.toggle(video);
      },
    });
    this.overlay.mount();
    return this.overlay;
  }
}
