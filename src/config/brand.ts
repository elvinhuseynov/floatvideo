/**
 * Centralized branding and external links.
 *
 * Replace these values to rebrand the extension. Leave a URL empty to hide the
 * corresponding link everywhere in the UI. Only https:// URLs are accepted.
 */
export const BRAND = {
  name: 'FloatVideo',
  shortName: 'FloatVideo',
  description:
    'Pop any video out into a floating, always-on-top window. Free, no ads, no tracking.',
  /** Patreon / Ko-fi / Buy Me a Coffee URL. Empty = the support button is hidden. */
  donationUrl: '',
  /** Public source repository. Empty = hidden. */
  repoUrl: '',
  /** Where users can report bugs (e.g. GitHub issues). Empty = hidden. */
  bugReportUrl: '',
  donationMessage:
    'FloatVideo is completely free, without ads or tracking. If it makes your daily life a little easier, consider supporting its development.',
} as const;

/** Returns true only for well-formed https URLs with a host. */
export function isSafeExternalUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.trim() === '') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname.length > 0 && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function configuredUrl(value: string): string | null {
  return isSafeExternalUrl(value) ? value : null;
}
