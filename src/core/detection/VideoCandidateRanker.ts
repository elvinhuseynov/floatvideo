/**
 * Chooses the most relevant video on a page.
 *
 * Scoring is a pure function of a few observable signals so it can be unit
 * tested without a DOM. Advertisement and thumbnail detection is heuristic.
 */

import type { SiteAdapter } from '../../adapters/types';
import type { VideoRegistry } from './VideoRegistry';

export const MIN_ELIGIBLE_WIDTH = 120;
export const MIN_ELIGIBLE_HEIGHT = 68;
export const RECENT_INTERACTION_MS = 10_000;

export interface CandidateSignals {
  /** Rendered size in CSS pixels. */
  width: number;
  height: number;
  /** Fraction of the element inside the viewport, 0–1. */
  visibleRatio: number;
  viewportWidth: number;
  viewportHeight: number;
  /** `display:none`, `visibility:hidden` or fully transparent. */
  hiddenByStyle: boolean;
  paused: boolean;
  ended: boolean;
  muted: boolean;
  loop: boolean;
  autoplay: boolean;
  readyState: number;
  isFullscreen: boolean;
  isPictureInPicture: boolean;
  msSinceInteraction: number | null;
  isLikelyAd: boolean;
  isIgnored: boolean;
  isPrimary: boolean;
  pipDisabledBySite: boolean;
}

export type IneligibleReason = 'hidden' | 'too-small' | 'ignored';

export interface CandidateScore {
  eligible: boolean;
  score: number;
  reason?: IneligibleReason;
}

export function scoreCandidate(s: CandidateSignals): CandidateScore {
  if (s.isIgnored) return { eligible: false, score: 0, reason: 'ignored' };
  // A video already in PiP is always the relevant one (so "toggle" can close it).
  if (s.isPictureInPicture) return { eligible: true, score: 1000 };
  if (s.hiddenByStyle || s.width <= 0 || s.height <= 0) {
    return { eligible: false, score: 0, reason: 'hidden' };
  }
  if (s.width < MIN_ELIGIBLE_WIDTH || s.height < MIN_ELIGIBLE_HEIGHT) {
    return { eligible: false, score: 0, reason: 'too-small' };
  }

  const playing = !s.paused && !s.ended;
  const viewportArea = Math.max(1, s.viewportWidth * s.viewportHeight);
  const areaFactor = Math.min(1, (s.width * s.height) / (viewportArea * 0.5));

  let score = 0;
  if (playing) score += 40;
  score += 25 * Math.max(0, Math.min(1, s.visibleRatio));
  score += 20 * areaFactor;
  if (s.isFullscreen) score += 30;
  if (s.isPrimary) score += 20;
  if (s.msSinceInteraction !== null && s.msSinceInteraction < RECENT_INTERACTION_MS) {
    score += 15 * (1 - s.msSinceInteraction / RECENT_INTERACTION_MS);
  }
  // Muted looping autoplay is the classic animated-thumbnail/background pattern:
  // the penalty cancels the "playing" bonus so a paused real video still wins.
  if (s.muted && s.loop && s.autoplay) score -= 45;
  else if (s.muted && s.loop) score -= 25;
  else if (s.muted && s.autoplay) score -= 15;
  else if (s.muted) score -= 4;
  if (s.isLikelyAd) score -= 35;
  if (s.readyState === 0) score -= 10;
  if (s.pipDisabledBySite) score -= 50;

  return { eligible: true, score: Math.round(score * 100) / 100 };
}

export interface RankedCandidate {
  video: HTMLVideoElement;
  signals: CandidateSignals;
  result: CandidateScore;
}

/** Highest-scoring eligible candidate, or `null`. Ties keep document order. */
export function pickBest(candidates: readonly RankedCandidate[]): RankedCandidate | null {
  let best: RankedCandidate | null = null;
  for (const c of candidates) {
    if (!c.result.eligible) continue;
    if (!best || c.result.score > best.result.score) best = c;
  }
  return best;
}

function visibleRatioFromRect(rect: DOMRect, vw: number, vh: number): number {
  const area = rect.width * rect.height;
  if (area <= 0) return 0;
  const w = Math.max(0, Math.min(rect.right, vw) - Math.max(rect.left, 0));
  const h = Math.max(0, Math.min(rect.bottom, vh) - Math.max(rect.top, 0));
  return (w * h) / area;
}

/** Reads ranking signals from the live DOM. */
export function collectSignals(
  video: HTMLVideoElement,
  ctx: { registry?: VideoRegistry; adapter?: SiteAdapter; now?: number },
): CandidateSignals {
  const doc = video.ownerDocument;
  const win = doc.defaultView ?? window;
  const rect = video.getBoundingClientRect();
  const style = win.getComputedStyle(video);
  const vw = win.innerWidth || doc.documentElement.clientWidth;
  const vh = win.innerHeight || doc.documentElement.clientHeight;
  const last = ctx.registry?.lastInteraction(video);
  const now = ctx.now ?? Date.now();
  const fs = doc.fullscreenElement ?? null;

  return {
    width: rect.width,
    height: rect.height,
    visibleRatio: visibleRatioFromRect(rect, vw, vh),
    viewportWidth: vw,
    viewportHeight: vh,
    hiddenByStyle:
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      (style.opacity !== '' && Number(style.opacity) === 0),
    paused: video.paused,
    ended: video.ended,
    muted: video.muted || video.volume === 0,
    loop: video.loop,
    autoplay: video.autoplay,
    readyState: video.readyState,
    isFullscreen: fs != null && (fs === video || fs.contains(video)),
    isPictureInPicture: doc.pictureInPictureElement === video,
    msSinceInteraction: last === undefined ? null : Math.max(0, now - last),
    isLikelyAd: ctx.adapter?.isLikelyAd?.(video) ?? false,
    isIgnored: ctx.adapter?.isIgnored?.(video) ?? false,
    isPrimary: ctx.adapter?.isPrimary?.(video) ?? false,
    pipDisabledBySite: video.disablePictureInPicture === true,
  };
}

export function rankVideos(
  videos: readonly HTMLVideoElement[],
  ctx: { registry?: VideoRegistry; adapter?: SiteAdapter; now?: number },
): RankedCandidate[] {
  return videos.map((video) => {
    const signals = collectSignals(video, ctx);
    return { video, signals, result: scoreCandidate(signals) };
  });
}
