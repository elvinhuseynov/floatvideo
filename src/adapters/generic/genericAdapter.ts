import type { SiteAdapter } from '../types';

const AD_TOKEN_RE =
  /^(ad|ads|advert|advertisement|ad-container|ad-slot|ad-unit|sponsored|preroll|ima-ad-container)$|^(ad|ads)[-_]|advert/i;
const MAX_ANCESTORS = 6;

function hasAdToken(el: Element): boolean {
  if (el.id && AD_TOKEN_RE.test(el.id)) return true;
  for (const token of el.classList) {
    if (AD_TOKEN_RE.test(token)) return true;
  }
  return false;
}

/** Heuristic: an ad-looking container close above the video. */
export function looksLikeAdContainer(video: HTMLVideoElement): boolean {
  let el: Element | null = video;
  for (let i = 0; el && i < MAX_ANCESTORS; i++) {
    if (hasAdToken(el)) return true;
    el = el.parentElement;
  }
  return false;
}

export const genericAdapter: SiteAdapter = {
  id: 'generic',
  matches: () => true,
  isLikelyAd: looksLikeAdContainer,
};
