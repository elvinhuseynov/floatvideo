import { DEFAULT_SETTINGS, normalizeSettings, type Settings } from './settings';

export const SETTINGS_KEY = 'floatvideo:settings';

/** The subset of `chrome.storage.StorageArea` this repository needs (eases testing). */
export interface StorageAreaLike {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(key: string): Promise<void>;
}

export interface StorageChangeSource {
  addListener(
    cb: (changes: Record<string, { newValue?: unknown; oldValue?: unknown }>, area: string) => void,
  ): void;
  removeListener(
    cb: (changes: Record<string, { newValue?: unknown; oldValue?: unknown }>, area: string) => void,
  ): void;
}

/**
 * Reads and writes preferences in `chrome.storage.local`. Preferences never
 * leave the device: `storage.sync` is intentionally not used.
 */
export class SettingsRepository {
  constructor(
    private readonly area: StorageAreaLike,
    private readonly changes: StorageChangeSource,
    private readonly areaName = 'local',
  ) {}

  async get(): Promise<Settings> {
    try {
      const result = await this.area.get(SETTINGS_KEY);
      return normalizeSettings(result[SETTINGS_KEY]);
    } catch {
      return normalizeSettings(undefined);
    }
  }

  async set(settings: Settings): Promise<Settings> {
    const normalized = normalizeSettings(settings);
    await this.area.set({ [SETTINGS_KEY]: normalized });
    return normalized;
  }

  /** Read-modify-write helper. */
  async update(mutate: (current: Settings) => Settings): Promise<Settings> {
    const current = await this.get();
    return this.set(mutate(current));
  }

  async reset(): Promise<Settings> {
    // Keep onboarding state so a reset does not re-open the welcome flow.
    const current = await this.get();
    return this.set({
      ...structuredClone(DEFAULT_SETTINGS),
      onboardingCompleted: current.onboardingCompleted,
    });
  }

  /** Calls `cb` with fresh settings whenever they change. Returns an unsubscribe function. */
  subscribe(cb: (settings: Settings) => void): () => void {
    const listener = (
      changes: Record<string, { newValue?: unknown; oldValue?: unknown }>,
      area: string,
    ) => {
      if (area !== this.areaName || !(SETTINGS_KEY in changes)) return;
      cb(normalizeSettings(changes[SETTINGS_KEY]?.newValue));
    };
    this.changes.addListener(listener);
    return () => this.changes.removeListener(listener);
  }
}
