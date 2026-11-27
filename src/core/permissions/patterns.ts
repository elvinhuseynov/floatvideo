/**
 * Pure helpers for Chrome match patterns (https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns).
 * Only the subset FloatVideo uses is supported: http(s) schemes and `/*` paths.
 */

export const ALL_SITES_PATTERN = '*://*/*';

export interface PopularSite {
  id: string;
  label: string;
  patterns: string[];
}

/** Priority-1 video sites offered as a one-click grant on the welcome page. */
export const POPULAR_SITES: readonly PopularSite[] = [
  {
    id: 'youtube',
    label: 'YouTube',
    patterns: ['*://*.youtube.com/*', '*://*.youtube-nocookie.com/*'],
  },
  { id: 'vimeo', label: 'Vimeo', patterns: ['*://*.vimeo.com/*'] },
  { id: 'twitch', label: 'Twitch', patterns: ['*://*.twitch.tv/*'] },
  { id: 'reddit', label: 'Reddit', patterns: ['*://*.reddit.com/*'] },
];

export const POPULAR_SITE_PATTERNS: string[] = POPULAR_SITES.flatMap((s) => s.patterns);

/** Is this a page where content scripts can run at all? */
export function isScriptableUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    // The Chrome Web Store never allows extension scripts.
    if (u.hostname === 'chromewebstore.google.com') return false;
    if (u.hostname === 'chrome.google.com' && u.pathname.startsWith('/webstore')) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Match patterns to request for a single site. Covers the `www.` twin so
 * `example.com` and `www.example.com` behave the same.
 */
export function originPatternsForHost(hostname: string): string[] {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (!host) return [];
  const bare = host.replace(/^www\./, '');
  const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(bare) || bare.startsWith('[') || !bare.includes('.');
  if (isIp) return [`*://${host}/*`];
  return Array.from(new Set([`*://${bare}/*`, `*://www.${bare}/*`]));
}

interface ParsedPattern {
  scheme: string;
  host: string;
  path: string;
}

function parsePattern(pattern: string): ParsedPattern | null {
  if (pattern === '<all_urls>') return { scheme: '*', host: '*', path: '/*' };
  const m = /^(\*|https?|file|ftp):\/\/([^/]*)(\/.*)$/.exec(pattern);
  if (!m) return null;
  return { scheme: m[1]!, host: m[2]!.toLowerCase(), path: m[3]! };
}

/** Whether `url` is covered by match pattern `pattern` (path must be `/*`-style). */
export function urlMatchesPattern(url: string, pattern: string): boolean {
  const p = parsePattern(pattern);
  if (!p) return false;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  const scheme = u.protocol.slice(0, -1);
  if (p.scheme === '*') {
    if (scheme !== 'http' && scheme !== 'https') return false;
  } else if (p.scheme !== scheme) {
    return false;
  }
  const host = u.hostname.toLowerCase();
  // Strip an optional port from the pattern host (Chrome ignores ports in patterns).
  const patternHost = p.host.replace(/:\d+$/, '');
  if (patternHost !== '*') {
    if (patternHost.startsWith('*.')) {
      const base = patternHost.slice(2);
      if (host !== base && !host.endsWith(`.${base}`)) return false;
    } else if (patternHost !== host) {
      return false;
    }
  }
  if (p.path === '/*') return true;
  const pathRe = new RegExp(
    '^' + p.path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$',
  );
  return pathRe.test(u.pathname + u.search);
}

export function urlMatchesAny(url: string, patterns: readonly string[]): boolean {
  return patterns.some((p) => urlMatchesPattern(url, p));
}

/** Keep only patterns usable for registering content scripts on web pages. */
export function webPatterns(origins: readonly string[] | undefined): string[] {
  return (origins ?? []).filter((o) => {
    const p = parsePattern(o);
    return p !== null && (p.scheme === '*' || p.scheme === 'http' || p.scheme === 'https');
  });
}

export function hasAllSites(origins: readonly string[] | undefined): boolean {
  return (origins ?? []).some(
    (o) => o === ALL_SITES_PATTERN || o === '<all_urls>' || o === 'https://*/*',
  );
}

/** Human-readable label for a granted pattern, e.g. `*://*.youtube.com/*` → `youtube.com (and subdomains)`. */
export function describePattern(pattern: string): string {
  if (pattern === ALL_SITES_PATTERN || pattern === '<all_urls>') return 'All websites';
  const p = parsePattern(pattern);
  if (!p) return pattern;
  const scheme = p.scheme === '*' ? '' : `${p.scheme}://`;
  if (p.host.startsWith('*.')) return `${scheme}${p.host.slice(2)} (and subdomains)`;
  return `${scheme}${p.host}`;
}
