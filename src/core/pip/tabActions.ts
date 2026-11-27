/**
 * Tab-level operations used by the popup and the keyboard shortcut.
 *
 * They talk to the in-page agent with `chrome.scripting.executeScript`,
 * which works on the active tab through `activeTab` even when the user has
 * not granted persistent site access.
 */

import { browser } from 'wxt/browser';
import { AGENT_GLOBAL, isFrameStatus, isPiPResult, type FrameStatus } from '../messaging/agentApi';
import { CONTENT_SCRIPT_FILE } from '../permissions/PermissionManager';
import { isScriptableUrl } from '../permissions/patterns';
import { failure } from './PictureInPictureController';
import type { PiPResult } from './types';

export interface FrameStatusEntry {
  frameId: number;
  status: FrameStatus;
}

export type TabStatus =
  { kind: 'unsupported-page' } | { kind: 'no-access' } | { kind: 'ok'; frames: FrameStatusEntry[] };

/** Runs in the page (isolated world). Must be self-contained. */
async function agentStatusInPage(key: string): Promise<unknown> {
  const agent = await (globalThis as Record<string, unknown>)[key];
  const api = agent as { isAlive?: () => boolean; status?: () => unknown } | null | undefined;
  if (!api || typeof api.isAlive !== 'function' || !api.isAlive()) return null;
  return api.status?.() ?? null;
}

/** Runs in the page (isolated world). Must be self-contained. */
async function agentToggleInPage(key: string, promptOnGestureError: boolean): Promise<unknown> {
  const agent = await (globalThis as Record<string, unknown>)[key];
  const api = agent as
    | {
        isAlive?: () => boolean;
        toggle?: (o: { promptOnGestureError: boolean }) => Promise<unknown>;
      }
    | null
    | undefined;
  if (!api || typeof api.isAlive !== 'function' || !api.isAlive() || !api.toggle) return null;
  return api.toggle({ promptOnGestureError });
}

async function probe(tabId: number) {
  const results = await browser.scripting.executeScript({
    target: { tabId, allFrames: true },
    func: agentStatusInPage,
    args: [AGENT_GLOBAL],
  });
  const ready: FrameStatusEntry[] = [];
  const missing: number[] = [];
  for (const r of results) {
    if (isFrameStatus(r.result)) ready.push({ frameId: r.frameId, status: r.result });
    else missing.push(r.frameId);
  }
  return { ready, missing };
}

/**
 * Makes sure the agent runs in every frame we can access. Injection is
 * idempotent: the agent reuses a live instance.
 */
async function ensureAgents(tabId: number): Promise<FrameStatusEntry[]> {
  const first = await probe(tabId);
  if (first.missing.length === 0) return first.ready;
  await browser.scripting.executeScript({
    target: { tabId, frameIds: first.missing },
    files: [CONTENT_SCRIPT_FILE as '/video-agent.js'],
  });
  return (await probe(tabId)).ready;
}

export async function getTabStatus(tabId: number, url: string | undefined): Promise<TabStatus> {
  if (url !== undefined && !isScriptableUrl(url)) return { kind: 'unsupported-page' };
  try {
    const frames = await ensureAgents(tabId);
    if (frames.length === 0) return { kind: 'no-access' };
    return { kind: 'ok', frames };
  } catch {
    // Typically: no permission for this page (chrome://, Web Store, PDF viewer, file:// without access).
    return url === undefined ? { kind: 'no-access' } : { kind: 'unsupported-page' };
  }
}

/** Picks the frame to act on: one already floating, else the best-scoring candidate. */
export function chooseFrame(frames: readonly FrameStatusEntry[]): FrameStatusEntry | null {
  const active = frames.find((f) => f.status.pipActive);
  if (active) return active;
  let best: FrameStatusEntry | null = null;
  for (const f of frames) {
    if (!f.status.candidate) continue;
    if (!best || f.status.candidate.score > (best.status.candidate?.score ?? -Infinity)) best = f;
  }
  return best ?? frames.find((f) => f.frameId === 0) ?? null;
}

/** Pops out the best video in the tab, or closes the current pop-out. */
export async function togglePipInTab(
  tabId: number,
  url: string | undefined,
  options: { promptOnGestureError: boolean },
): Promise<PiPResult> {
  const status = await getTabStatus(tabId, url);
  if (status.kind !== 'ok') return failure('not-supported', 'FloatVideo cannot run on this page.');
  const frame = chooseFrame(status.frames);
  if (!frame) return failure('no-video');
  if (!frame.status.siteEnabled) return failure('site-disabled');
  try {
    const [result] = await browser.scripting.executeScript({
      target: { tabId, frameIds: [frame.frameId] },
      func: agentToggleInPage,
      args: [AGENT_GLOBAL, options.promptOnGestureError],
    });
    return isPiPResult(result?.result) ? result.result : failure('unknown');
  } catch {
    return failure('unknown');
  }
}
