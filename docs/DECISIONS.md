# Decision log

Newest first. Each entry gives the decision, why it was made, and what follows from it.

## D-016 · Store screenshots come from the real UI on a self-made demo page (2026-11-27)

**Decision.** `scripts/store-screenshots.mjs` captures the real hover button, popup and settings pages. The demo page uses a canvas animation and is served under the reserved domain `demo.floatvideo.example`, through a `screenshots` build mode that pre-grants only that domain. For the popup shot, the popup is pointed at the demo tab so it shows that page's real status.

**Why.** Store images must show the actual product and must not include third-party content or trademarks (no real video sites).

**Limit.** The floating window is an OS window and is captured by hand (STORE_LISTING.md).

## D-015 · Minimum Chrome 119 (2026-11-27)

**Decision.** Raised `minimum_chrome_version` from 116 to 119.

**Why.** `scripting.registerContentScripts` with `matchOriginAsFallback` needs Chrome 119. On 116–118, registration would fail and the hover button would never appear on granted sites.

## D-014 · Icons rendered by our own script, not @wxt-dev/auto-icons (2026-11-27)

**Decision.** `scripts/generate-icons.mjs` (sharp) renders 16, 32 and 48 px full-bleed, and 128 px as 96 px artwork plus 16 px padding.

**Why.** The Chrome Web Store image guidelines ask for padding on the 128 px icon, but small toolbar icons need to be full-bleed to stay legible. auto-icons renders one image for every size.

## D-013 · Popup checks access for the page's exact origin (2026-11-27)

**Decision.** The popup decides whether to offer "Allow hover button" by checking `permissions.contains` for `<scheme>://<host>/*` of the current page.

**Why.** It used to check `*://host/*`, which returns false when only one scheme was granted, so it offered access the site already had.

## D-012 · No-gesture e2e path uses a 6 s deferral (2026-11-27)

**Decision.** The test for the "user gesture required" fallback defers the call by 6 seconds.

**Why.** Playwright evaluates with `userGesture: true`. Chrome carries that gesture through `scripting.executeScript`: in tests, PiP opened from the service worker even after a 50 ms delay. To exercise the real no-gesture path, the call has to wait out Chrome's ~5 s activation window. A plain page probe (no extension) confirmed that Chromium does enforce activation for PiP, with `NotAllowedError` both headless and headed.

**Consequence.** The suite is about 6 s slower.

## D-011 · Thumbnail penalty must cancel the "playing" bonus (2026-11-27)

**Decision.** A muted, looping, autoplaying video gets a −45 penalty.

**Why.** The browser tests showed a muted looping banner outranking a paused main video. The penalty now offsets the +40 "playing" bonus. A muted looping video can still be selected when it is the only candidate.

## D-010 · `disablePictureInPicture` is respected (2026-11-27)

**Decision.** Videos where the site set `disablePictureInPicture` are not popped out.

**Why.** The site has stated its intent, and the spec says not to bypass website policies. Google's own PiP sample extension also filters these videos out.

**Consequence.** The popup and the in-page message both explain that the website turned off pop-out for that video.

## D-009 · Overlay in the top layer via `popover="manual"` (2026-11-27)

**Decision.** The overlay host is shown as a manual popover.

**Why.** It stacks above fullscreen players and every z-index war without being moved into the player's DOM, which could break layouts or be removed by re-renders. Manual popovers do not close the site's own popovers.

**Fallback.** Where the popover API is missing: `z-index: 2147483647`, and re-parenting into the fullscreen element.

## D-008 · Closed shadow root plus inline `!important` host styles (2026-11-27)

**Decision.** The overlay lives in a closed shadow root, and its host carries inline `!important` styles.

**Why.** Pages cannot restyle or script the button, even with universal `* {…!important}` rules.

**Trade-off.** Tests read the state from the `data-state` and `data-prompt` attributes on the host.

## D-007 · Hover detection by rectangle hit-testing (2026-11-27)

**Decision.** Instead of listening on `<video>` elements, the overlay hit-tests the pointer against the rectangles of registered, on-screen videos.

**Why.** Most players (YouTube, Vimeo, Twitch) put control layers above the `<video>`, so `mouseenter` on the video never fires.

**Cost.** One rAF-throttled `pointermove` listener per frame, plus `getBoundingClientRect` on a handful of on-screen videos.

## D-006 · Content script as an unlisted script, registered at runtime (2026-11-27)

**Decision.** The content script is built as an unlisted script and registered at runtime by the service worker.

**Why.** WXT's `registration: 'runtime'` copies `matches` into `host_permissions`, which would grant access at install. An unlisted script plus our own `registerContentScripts` keeps `host_permissions` empty.

**Related.** `persistAcrossSessions: true`. The registration is re-synced on install, update and startup, and whenever permissions change.

## D-005 · Opt-in site access (user decision, 2026-11-27)

**Decision.** No host permissions at install; access is requested later.

**Why.** It is privacy-friendly and avoids the broad "read and change all your data" warning at install.

**How access is granted.**

- The welcome page offers: popular sites (YouTube, Vimeo, Twitch, Reddit), all websites, or "choose per site".
- The popup can grant the current site.
- Pop-out from the popup or keyboard shortcut works on any page via `activeTab`.

## D-004 · TypeScript 6.0 instead of 7.0 (2026-11-27)

**Decision.** Use TypeScript 6.0.

**Why.** `typescript-eslint` 8.74 supports TypeScript `<6.1`. Upgrade when typescript-eslint supports TypeScript 7.

## D-003 · Playwright Chromium, not branded Chrome, for automation (2026-11-27)

**Decision.** Browser tests run in Playwright's bundled Chromium; the WXT runner is disabled.

**Why.** Branded Google Chrome 137+ ignores `--load-extension`. Developers load `dist/chrome-mv3(-dev)` unpacked by hand.

## D-002 · Native PiP first; Document PiP deferred to Milestone 3 (2026-11-27)

**Decision.** Ship native Picture-in-Picture first. A shared `PiPAdapter` interface is in place so the enhanced player can be added later without touching callers.

## D-001 · Stack (2026-11-27)

**Decision.**

- WXT 0.21 with Vite 8, React 19 for the popup and settings only, and plain TypeScript in the page.
- Vitest 5 with happy-dom for unit tests; Playwright 1.65 for browser tests; ESLint 10 and Prettier 3.
- pnpm.
- Settings in `chrome.storage.local` only; there is no sync and there are no servers.

## Research notes (official sources, 2026-11-27)

**`scripting.registerContentScripts`**

- `allFrames` defaults to false.
- `matchOriginAsFallback` requires Chrome 119+.
- `persistAcrossSessions` defaults to true.
- `world` can be ISOLATED or MAIN.

**`permissions.request`**

- Must be called from a user gesture.
- Only works for optional permissions.
- `onAdded` fires in the service worker.
- The docs don't say whether the popup stays open during the prompt, so the service worker reacts to `onAdded` independently.

**Google's PiP sample extension**

- Uses `action.onClicked` → `executeScript({ allFrames: true, files })` → `requestPictureInPicture()`.
- Filters out videos with `disablePictureInPicture` and `readyState === 0`.

**Auto-PiP for media playback** (Chrome 134+, desktop)

- The `enterpictureinpicture` Media Session handler only fires for top-frame media.
- The media must be audible, focused and playing, and the site must pass the engagement threshold or have user permission.
- One window at a time.
- No documented behaviour for extensions. Relevant to Milestone 4.
