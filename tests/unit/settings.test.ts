import { describe, expect, it, vi } from 'vitest';
import { SETTINGS_KEY, SettingsRepository } from '../../src/core/storage/SettingsRepository';
import {
  DEFAULT_SETTINGS,
  isSiteEnabled,
  normalizeHost,
  normalizeSettings,
  withSiteEnabled,
} from '../../src/core/storage/settings';

function fakeStorage() {
  const data: Record<string, unknown> = {};
  const listeners = new Set<
    (c: Record<string, { newValue?: unknown; oldValue?: unknown }>, area: string) => void
  >();
  const area = {
    get: vi.fn(async (key: string) => (key in data ? { [key]: structuredClone(data[key]) } : {})),
    set: vi.fn(async (items: Record<string, unknown>) => {
      for (const [k, v] of Object.entries(items)) {
        const oldValue = data[k];
        data[k] = structuredClone(v);
        for (const l of listeners) l({ [k]: { newValue: v, oldValue } }, 'local');
      }
    }),
    remove: vi.fn(async (key: string) => {
      delete data[key];
    }),
  };
  const changes = {
    addListener: (l: never) => listeners.add(l),
    removeListener: (l: never) => listeners.delete(l),
  };
  return { data, area, changes, listeners };
}

describe('normalizeSettings', () => {
  it('returns defaults for garbage', () => {
    for (const raw of [undefined, null, 42, 'x', [], { overlay: 'nope' }]) {
      expect(normalizeSettings(raw)).toEqual(DEFAULT_SETTINGS);
    }
  });

  it('keeps valid values and repairs invalid ones', () => {
    const s = normalizeSettings({
      enabled: false,
      overlay: {
        position: 'top-right',
        size: 'huge',
        opacity: 7,
        visibility: 'always',
        animations: 'no',
        showInFullscreen: 'yes',
      },
      sites: { 'WWW.Example.com': { enabled: false }, 'bad host!': { enabled: false }, 'x.com': 3 },
    });
    expect(s.enabled).toBe(false);
    expect(s.overlay.position).toBe('top-right');
    expect(s.overlay.size).toBe('medium');
    expect(s.overlay.opacity).toBe(1);
    expect(s.overlay.visibility).toBe('always');
    expect(s.overlay.animations).toBe(true);
    expect(s.overlay.showInFullscreen).toBe(false);
    expect(s.sites).toEqual({ 'example.com': { enabled: false } });
  });

  it('hides the button in full screen by default, and keeps a stored choice', () => {
    expect(DEFAULT_SETTINGS.overlay.showInFullscreen).toBe(false);
    // Settings saved by 0.1.0 have no such field: they get the default.
    expect(normalizeSettings({ overlay: { size: 'large' } }).overlay.showInFullscreen).toBe(false);
    expect(
      normalizeSettings({ overlay: { showInFullscreen: true } }).overlay.showInFullscreen,
    ).toBe(true);
  });

  it('clamps opacity to the supported range', () => {
    expect(normalizeSettings({ overlay: { opacity: 0 } }).overlay.opacity).toBe(0.4);
    expect(normalizeSettings({ overlay: { opacity: 0.734 } }).overlay.opacity).toBe(0.73);
    expect(normalizeSettings({ overlay: { opacity: Number.NaN } }).overlay.opacity).toBe(1);
  });
});

describe('per-site rules', () => {
  it('normalizes hosts', () => {
    expect(normalizeHost('WWW.YouTube.com.')).toBe('youtube.com');
  });

  it('disables and re-enables a site', () => {
    const off = withSiteEnabled(DEFAULT_SETTINGS, 'www.vimeo.com', false);
    expect(isSiteEnabled(off, 'vimeo.com')).toBe(false);
    expect(isSiteEnabled(off, 'www.vimeo.com')).toBe(false);
    expect(isSiteEnabled(off, 'youtube.com')).toBe(true);
    const on = withSiteEnabled(off, 'vimeo.com', true);
    expect(on.sites).toEqual({});
    expect(isSiteEnabled(on, 'vimeo.com')).toBe(true);
  });

  it('master switch overrides sites', () => {
    expect(isSiteEnabled({ ...DEFAULT_SETTINGS, enabled: false }, 'youtube.com')).toBe(false);
  });
});

describe('SettingsRepository', () => {
  it('persists, reads back and notifies subscribers', async () => {
    const { area, changes, data } = fakeStorage();
    const repo = new SettingsRepository(area, changes);
    expect(await repo.get()).toEqual(DEFAULT_SETTINGS);

    const seen: boolean[] = [];
    const unsubscribe = repo.subscribe((s) => seen.push(s.overlay.enabled));
    await repo.update((s) => ({ ...s, overlay: { ...s.overlay, enabled: false } }));
    expect((data[SETTINGS_KEY] as { overlay: { enabled: boolean } }).overlay.enabled).toBe(false);
    expect((await repo.get()).overlay.enabled).toBe(false);
    expect(seen).toEqual([false]);

    unsubscribe();
    await repo.update((s) => ({ ...s, enabled: false }));
    expect(seen).toEqual([false]);
  });

  it('reset keeps onboarding state', async () => {
    const { area, changes } = fakeStorage();
    const repo = new SettingsRepository(area, changes);
    await repo.update((s) => ({ ...s, onboardingCompleted: true, enabled: false }));
    const after = await repo.reset();
    expect(after.enabled).toBe(true);
    expect(after.onboardingCompleted).toBe(true);
  });

  it('falls back to defaults when storage fails', async () => {
    const { changes } = fakeStorage();
    const repo = new SettingsRepository(
      {
        get: async () => Promise.reject(new Error('boom')),
        set: async () => {},
        remove: async () => {},
      },
      changes,
    );
    expect(await repo.get()).toEqual(DEFAULT_SETTINGS);
  });

  it('ignores changes from other storage areas and keys', async () => {
    const { area, changes, listeners } = fakeStorage();
    const repo = new SettingsRepository(area, changes);
    const cb = vi.fn();
    repo.subscribe(cb);
    for (const l of listeners) {
      l({ [SETTINGS_KEY]: { newValue: {} } }, 'sync');
      l({ other: { newValue: 1 } }, 'local');
    }
    expect(cb).not.toHaveBeenCalled();
  });
});
