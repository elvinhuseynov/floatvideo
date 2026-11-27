# Testing

## Automated

| Layer               | Tooling                                     | Command         | What it proves                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------- | ------------------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit                | Vitest + happy-dom                          | `pnpm test`     | Logic: ranking, detection (dynamic, removal, replacement, moves, shadow DOM, SPA events), overlay lifecycle and listener cleanup, settings validation and persistence, message validation, permission pattern logic, PiP controller error mapping, request coalescing, toggling and fallback. **The PiP APIs are mocked here**, so these tests say nothing about real floating windows.                                                                                           |
| Browser integration | Playwright + bundled Chromium + `e2e` build | `pnpm test:e2e` | The real extension loaded in Chromium: manifest and permissions, dynamic content-script registration, the popup and settings pages render, hover shows the button, clicking it really enters PiP (`document.pictureInPictureElement`) and closes it again, shadow DOM, dynamic insertion, SPA navigation (one host only), scrolling, ranking, `disablePictureInPicture`, gesture carried through `executeScript`, the no-gesture fallback prompt, iframes, and per-site toggling. |
| All                 |                                             | `pnpm verify`   | Type check, lint, formatting, unit tests, production build, browser tests (skipped with a notice if Chromium is missing).                                                                                                                                                                                                                                                                                                                                                         |

Setup for browser tests (one time): `pnpm exec playwright install chromium`. Run headed with `HEADED=1 pnpm test:e2e`.

The `e2e` build (`wxt build --mode e2e`) is identical to production except that it pre-grants `http://127.0.0.1/*` and `http://localhost/*`, so tests don't need a permission prompt. It is never shipped.

### Known limits of automation

- **OS-level window behaviour is not verified.** That covers always-on-top, moving and resizing, staying visible over other apps, and behaviour when Chrome is minimized. Playwright can confirm that Chromium entered PiP, but it can't inspect the floating OS window.
- **The real toolbar popup and real keyboard shortcuts can't be driven by Playwright.** Tests show that a gesture in the extension context carries through `executeScript`. Confirm real popup clicks and Alt+Shift+P by hand.
- **No real-site tests.** Only local fixtures are automated. Results for real sites are recorded by hand in COMPATIBILITY.md.
- Playwright's Chromium lacks proprietary codecs. The fixtures use a self-made VP8/Opus WebM (`pnpm media:generate`), or a canvas stream as a fallback.

## Fixtures

`pnpm fixtures` serves `tests/fixtures` at http://127.0.0.1:4173 (also reachable at http://localhost:4173, a different origin, used for the cross-origin iframe).

| Page          | Scenario                                                            |
| ------------- | ------------------------------------------------------------------- |
| single.html   | One video under a fake controls layer                               |
| multiple.html | Main video, muted looping banner, tiny thumbnail, second video      |
| hidden.html   | `display:none` and `visibility:hidden` videos next to a visible one |
| dynamic.html  | Video inserted after load and on button click                       |
| iframe.html   | Same-origin and cross-origin iframes                                |
| shadow.html   | Video inside an open shadow root of a custom element                |
| spa.html      | `pushState` navigation; reused and new video elements               |
| replace.html  | Video element replaced on demand                                    |
| disabled.html | `disablePictureInPicture`                                           |
| scroll.html   | Long page with a sticky header                                      |

To try the fixtures in your own Chrome, grant FloatVideo access to `127.0.0.1` with the popup's "Allow hover button on this site", or use the popup and shortcut without granting access.

## Performance check

`pnpm perf` runs the same scripted session in Playwright Chromium with and without FloatVideo:

- 200 in-page (`pushState`) navigations on `spa.html`, hovering the video after each;
- 600 pointer moves over a playing video.

It compares JS heap, DOM nodes and event listeners after garbage collection, and page script time.

Result on 2026-11-27 (macOS, Apple silicon, headless Chromium):

| Measure                           | With FloatVideo          | Without  |
| --------------------------------- | ------------------------ | -------- |
| Heap growth after 200 navigations | +0.23 MB                 | +0.19 MB |
| DOM node growth                   | +164                     | +164     |
| Event listener growth             | +1                       | +1       |
| Overlay hosts (start → end)       | 1 → 1                    | —        |
| Script time for 600 pointer moves | 69 ms (≈0.1 ms per move) | 5 ms     |

No leak was detected. A long real-world YouTube session is still covered by manual test F.

## Manual test plan (macOS first)

Build with `pnpm build`, then load `dist/chrome-mv3` unpacked (see README). Record results in COMPATIBILITY.md.

**A. Install and onboarding**

1. The welcome page opens on install. Choose **Popular video sites**; Chrome shows a permission prompt naming those sites. Accept it.
2. The "All set" message appears. In `chrome://extensions` → Details → Site access, the four sites are listed.

**B. Core pop-out on YouTube** (milestone 1 acceptance)

1. Open a YouTube video and hover over it. A small dark button fades in at the top center, without covering the title or controls.
2. Click it. A floating window opens and the page shows Chrome's "Playing in picture-in-picture" placeholder.
3. Switch to another app (Finder, an editor). The window stays on top and playback continues.
4. Drag and resize the window. Minimize Chrome; playback continues (subject to OS and Chrome behaviour).
5. Close the window with ✕. The video returns to the page. Note whether playback paused (Chrome's ✕ pauses; its "back to tab" button keeps playing).
6. Repeat with the toolbar popup → **Pop out video**. The popup closes and the video floats.
   - If the popup instead says Chrome needs a click on the page, note it. That is the gesture fallback; the in-page prompt should then work.
7. Press **⌥⇧P** (Alt+Shift+P). The video pops out; press it again and the video returns. If the in-page prompt appears instead, note it.
8. With the video floating, switch to another tab and run "Return to the tab of the floating video". Either use the popup button, or assign a shortcut at `chrome://extensions/shortcuts`.

**C. Hover button behaviour** (milestone 2 acceptance)

1. Navigate between YouTube videos without reloading (click recommendations) 10 or more times. There should only ever be one button, and it should keep working.
2. Theater mode, fullscreen and the mini-player: the button should be correctly positioned in each.
3. YouTube home page: hovering thumbnails with inline previews should not show the button.
4. YouTube Shorts: hover → button → pop out.
5. Clicking the button must not pause or play the video underneath. Native controls must keep working.
6. Settings → Pop-out button: change position, size, opacity and "Always". Changes apply live without reloading.
7. Popup → "Enabled on this site" off: the button disappears immediately and the popup shows "Turned off on youtube.com". Turn it back on.
8. Keyboard: Tab into the player; the button appears over it. The button is a real `<button>` with a visible focus ring, but it sits at the **end** of the page's tab order, because it lives outside the player. The main keyboard path is the shortcut ⌥⇧P. Check that Shift+Tab from the end of the page reaches it, and that Enter activates it.
9. macOS → Accessibility → Reduce motion: the button appears and disappears without a fade.

**D. Per-site access**

1. On a site that hasn't been granted (e.g. a news site with video), the popup shows "Allow hover button on this site". **Pop out video** still works without granting.
2. Grant access. The button appears on that page without reloading.
3. Settings → Website access → Remove. The button disappears from open tabs of that site.

**E. Other sites** (record each in COMPATIBILITY.md): Vimeo, Twitch (live and VOD), Reddit, Dailymotion, X, Facebook, Instagram, and an embedded YouTube player on a third-party page.

**F. Memory (long session)**

1. Open DevTools → Memory. Take a heap snapshot on a YouTube watch page.
2. Navigate 30 videos via recommendations, then take another snapshot.
3. Search for `floatvideo-ui`: there should be exactly one host element. Detached `HTMLVideoElement` counts should not grow steadily.
