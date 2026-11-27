import type { SiteAdapter } from '../types';

const YT_HOST_RE = /(^|\.)(youtube\.com|youtube-nocookie\.com)$/;

/** Hover/inline preview players on YouTube home, search and channel pages. */
const PREVIEW_SELECTOR = [
  '#inline-preview-player',
  'ytd-video-preview',
  '#video-preview',
  'ytd-moving-thumbnail-renderer',
  'ytm-inline-preview-renderer',
].join(',');

export const youtubeAdapter: SiteAdapter = {
  id: 'youtube',
  matches: (hostname) => YT_HOST_RE.test(hostname),
  isIgnored(video) {
    return video.closest(PREVIEW_SELECTOR) !== null;
  },
  // YouTube plays ads inside the main <video> element itself; the user still
  // wants that player, so ads are not penalized here.
  isLikelyAd: () => false,
  isPrimary(video) {
    return (
      video.classList.contains('html5-main-video') &&
      video.closest('#movie_player, #shorts-player, .html5-video-player') !== null
    );
  },
  onNavigate(doc, cb) {
    const events = ['yt-navigate-finish', 'yt-page-data-updated'];
    for (const e of events) doc.addEventListener(e, cb);
    return () => {
      for (const e of events) doc.removeEventListener(e, cb);
    };
  },
};
