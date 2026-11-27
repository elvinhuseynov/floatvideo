import { genericAdapter } from './generic/genericAdapter';
import type { SiteAdapter } from './types';
import { youtubeAdapter } from './youtube/youtubeAdapter';

const SITE_ADAPTERS: readonly SiteAdapter[] = [youtubeAdapter];

/** Returns the site-specific adapter for `hostname`, or the generic one. */
export function adapterForHost(hostname: string): SiteAdapter {
  const host = hostname.toLowerCase();
  return SITE_ADAPTERS.find((a) => a.matches(host)) ?? genericAdapter;
}

export type { SiteAdapter };
