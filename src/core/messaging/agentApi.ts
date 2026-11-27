/**
 * Contract between extension pages / the service worker and the in-page
 * agent (content script). Extension contexts call the agent with
 * `chrome.scripting.executeScript({ func })`, which runs in the extension's
 * isolated world where the agent stores itself on `globalThis`. Pages cannot
 * see or call it.
 */

import type { PiPErrorCode, PiPResult } from '../pip/types';

export const AGENT_GLOBAL = '__floatvideoAgent';

export interface CandidateSummary {
  width: number;
  height: number;
  playing: boolean;
  muted: boolean;
  live: boolean;
  score: number;
  pipDisabledBySite: boolean;
}

export interface FrameStatus {
  /** Agent protocol version, for forward compatibility. */
  v: 1;
  hostname: string;
  isTopFrame: boolean;
  siteEnabled: boolean;
  pipActive: boolean;
  videoCount: number;
  candidate: CandidateSummary | null;
  /** Why the best video can't be popped out, if known up front. */
  blocker: PiPErrorCode | null;
}

export interface AgentApi {
  readonly version: 1;
  isAlive(): boolean;
  status(): FrameStatus;
  /**
   * Pops out the most relevant video, or closes the pop-out if this frame has
   * one. When `promptOnGestureError` is set and the browser demands a user
   * gesture, an in-page "Click to pop out" prompt is shown.
   */
  toggle(options?: { promptOnGestureError?: boolean }): Promise<PiPResult>;
  exit(): Promise<PiPResult>;
  destroy(): void;
}

export function isFrameStatus(value: unknown): value is FrameStatus {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    v.v === 1 &&
    typeof v.hostname === 'string' &&
    typeof v.isTopFrame === 'boolean' &&
    typeof v.siteEnabled === 'boolean' &&
    typeof v.pipActive === 'boolean' &&
    typeof v.videoCount === 'number' &&
    (v.candidate === null || typeof v.candidate === 'object')
  );
}

const ERROR_CODES: readonly PiPErrorCode[] = [
  'no-video',
  'not-supported',
  'disabled-by-site',
  'blocked',
  'not-ready',
  'needs-user-gesture',
  'site-disabled',
  'unknown',
];

export function isPiPResult(value: unknown): value is PiPResult {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  if (v.ok === true) return v.action === 'entered' || v.action === 'exited';
  return (
    v.ok === false && typeof v.message === 'string' && ERROR_CODES.includes(v.error as PiPErrorCode)
  );
}
