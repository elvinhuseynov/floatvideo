/**
 * Remembers which tab hosts the floating video, in `chrome.storage.session`
 * (memory-only, cleared when the browser closes) because MV3 service workers
 * are ephemeral and lose in-memory state.
 */

export const PIP_TAB_KEY = 'floatvideo:pip-tab';

export interface PipTabRecord {
  tabId: number;
  windowId: number;
  frameId: number;
  since: number;
}

export interface SessionAreaLike {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(key: string): Promise<void>;
}

function isRecord(v: unknown): v is PipTabRecord {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    Number.isInteger(r.tabId) &&
    Number.isInteger(r.windowId) &&
    Number.isInteger(r.frameId) &&
    typeof r.since === 'number'
  );
}

export class PipTabStore {
  constructor(private readonly area: SessionAreaLike) {}

  async get(): Promise<PipTabRecord | null> {
    try {
      const value = (await this.area.get(PIP_TAB_KEY))[PIP_TAB_KEY];
      return isRecord(value) ? value : null;
    } catch {
      return null;
    }
  }

  async set(record: PipTabRecord): Promise<void> {
    await this.area.set({ [PIP_TAB_KEY]: record });
  }

  /** Clears the record, optionally only if it belongs to `tabId`. */
  async clear(tabId?: number): Promise<void> {
    if (tabId !== undefined) {
      const current = await this.get();
      if (!current || current.tabId !== tabId) return;
    }
    await this.area.remove(PIP_TAB_KEY);
  }
}
