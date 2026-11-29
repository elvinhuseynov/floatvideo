/**
 * Typed user preferences with defaults and defensive validation.
 *
 * Stored values may come from an older version or be corrupted, so every read
 * goes through `normalizeSettings`, which never throws and always returns a
 * complete, valid object.
 */

export const SETTINGS_VERSION = 1;

export const OVERLAY_POSITIONS = ['top-left', 'top-center', 'top-right'] as const;
export const OVERLAY_SIZES = ['small', 'medium', 'large'] as const;
export const OVERLAY_VISIBILITIES = ['hover', 'always'] as const;

export type OverlayPosition = (typeof OVERLAY_POSITIONS)[number];
export type OverlaySize = (typeof OVERLAY_SIZES)[number];
export type OverlayVisibility = (typeof OVERLAY_VISIBILITIES)[number];

export interface OverlaySettings {
  /** Show the pop-out button over videos at all. */
  enabled: boolean;
  visibility: OverlayVisibility;
  position: OverlayPosition;
  size: OverlaySize;
  /** 0.4 – 1 */
  opacity: number;
  animations: boolean;
  /** Show the button while the page is in full screen (off by default: it gets in the way there). */
  showInFullscreen: boolean;
}

export interface SiteSettings {
  enabled: boolean;
}

export interface Settings {
  version: typeof SETTINGS_VERSION;
  /** Master switch for the whole extension. */
  enabled: boolean;
  overlay: OverlaySettings;
  /** Keyed by normalized hostname (see `normalizeHost`). */
  sites: Record<string, SiteSettings>;
  onboardingCompleted: boolean;
}

export const OPACITY_MIN = 0.4;
export const OPACITY_MAX = 1;

export const DEFAULT_SETTINGS: Settings = Object.freeze({
  version: SETTINGS_VERSION,
  enabled: true,
  overlay: Object.freeze({
    enabled: true,
    visibility: 'hover',
    position: 'top-center',
    size: 'medium',
    opacity: 1,
    animations: true,
    showInFullscreen: false,
  }),
  sites: Object.freeze({}),
  onboardingCompleted: false,
}) as Settings;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pickEnum<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function pickBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

export function clampOpacity(value: unknown, fallback = DEFAULT_SETTINGS.overlay.opacity): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(OPACITY_MAX, Math.max(OPACITY_MIN, Math.round(value * 100) / 100));
}

/** Lowercases and strips a leading `www.` so both variants share preferences. */
export function normalizeHost(hostname: string): string {
  return hostname
    .trim()
    .toLowerCase()
    .replace(/\.$/, '')
    .replace(/^www\./, '');
}

const HOST_RE = /^[a-z0-9.-]{1,253}$|^\[[0-9a-f:]+\]$/;

export function normalizeSettings(raw: unknown): Settings {
  const src = isRecord(raw) ? raw : {};
  const overlaySrc = isRecord(src.overlay) ? src.overlay : {};
  const d = DEFAULT_SETTINGS;

  const sites: Record<string, SiteSettings> = {};
  if (isRecord(src.sites)) {
    for (const [host, value] of Object.entries(src.sites)) {
      const key = normalizeHost(host);
      if (!HOST_RE.test(key) || !isRecord(value)) continue;
      sites[key] = { enabled: pickBool(value.enabled, true) };
    }
  }

  return {
    version: SETTINGS_VERSION,
    enabled: pickBool(src.enabled, d.enabled),
    overlay: {
      enabled: pickBool(overlaySrc.enabled, d.overlay.enabled),
      visibility: pickEnum(overlaySrc.visibility, OVERLAY_VISIBILITIES, d.overlay.visibility),
      position: pickEnum(overlaySrc.position, OVERLAY_POSITIONS, d.overlay.position),
      size: pickEnum(overlaySrc.size, OVERLAY_SIZES, d.overlay.size),
      opacity: clampOpacity(overlaySrc.opacity),
      animations: pickBool(overlaySrc.animations, d.overlay.animations),
      showInFullscreen: pickBool(overlaySrc.showInFullscreen, d.overlay.showInFullscreen),
    },
    sites,
    onboardingCompleted: pickBool(src.onboardingCompleted, d.onboardingCompleted),
  };
}

/** Whether FloatVideo should be active on the given hostname. */
export function isSiteEnabled(settings: Settings, hostname: string): boolean {
  if (!settings.enabled) return false;
  return settings.sites[normalizeHost(hostname)]?.enabled !== false;
}

export function withSiteEnabled(settings: Settings, hostname: string, enabled: boolean): Settings {
  const key = normalizeHost(hostname);
  const sites = { ...settings.sites };
  if (enabled) {
    // "Enabled" is the default, so remove the entry instead of storing noise.
    delete sites[key];
  } else {
    sites[key] = { enabled: false };
  }
  return { ...settings, sites };
}
