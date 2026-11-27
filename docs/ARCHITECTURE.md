# Architecture

FloatVideo is a Manifest V3 extension built with WXT, TypeScript (strict) and React (popup and settings only).
In-page code is plain TypeScript with no framework, to keep it small and fast.

## Contexts

```
┌──────────────────────────┐  executeScript (activeTab or host permission)  ┌──────────────────────────────┐
│ Popup (React)            │ ─────────────────────────────────────────────▶ │ In-page agent (video-agent.js)│
│ Settings page (React)    │                                                │  one per frame, isolated world│
└──────────┬───────────────┘                                                │  VideoDetector / Registry     │
           │ chrome.storage.local (settings)                                │  CandidateRanker / Adapters   │
           ▼                                                                │  OverlayController            │
┌──────────────────────────┐  registerContentScripts(granted origins)       │  PictureInPictureController   │
│ Service worker           │ ─────────────────────────────────────────────▶ │                               │
│  commands, permissions,  │ ◀───────────── runtime message: pip-state ──── │                               │
│  PiP-tab tracking        │ ───── tabs.sendMessage: access-revoked ──────▶ │                               │
└──────────────────────────┘                                                └──────────────────────────────┘
```

### In-page agent (`entrypoints/video-agent.ts` → `src/core/agent/VideoAgent.ts`)

- Built as a **WXT unlisted script**, so it is _not_ in the manifest. WXT's `registration: 'runtime'` option would copy its match patterns into `host_permissions` and grant site access at install, which goes against the opt-in model.
- It starts in one of two ways:
  1. The service worker registers it with `chrome.scripting.registerContentScripts` for the origins the user granted (`allFrames`, `matchOriginAsFallback`, `document_idle`, persistent).
  2. The popup or keyboard shortcut injects it on demand with `scripting.executeScript`, using `activeTab`. Nothing is granted permanently.
- Injection is idempotent. The agent stores itself, or the promise of its startup, on `globalThis.__floatvideoAgent` in the extension's isolated world, which the page cannot see. A new injection reuses a live agent. It replaces an orphan, meaning an agent whose extension context was invalidated by an update or reload.
- Extension contexts call the agent through `executeScript({ func })`. The functions are self-contained and read the global, and every result is validated (`isFrameStatus`, `isPiPResult`).

### Detection (`src/core/detection`)

- `VideoRegistry` holds the set of known `<video>` elements. It also tracks:
  - intersection ratios from an IntersectionObserver, so off-screen videos are skipped during hover hit-testing;
  - the last user interaction with each video, using a WeakMap.
- `VideoDetector` is event-driven:
  - a one-time `querySelectorAll('video')`;
  - a single MutationObserver per observed root, which only looks at the _added and removed nodes_ of each batch;
  - capture-phase `loadedmetadata`, `play` and `playing` listeners;
  - an idle-time sweep for open shadow roots (bounded), plus lazy discovery under the pointer (`elementsFromPoint` drilling into open shadow roots, throttled to once every 300 ms);
  - removed videos pruned in a microtask, so an element that is moved (removed and re-inserted in the same task) survives.

  It never scans the full DOM in response to a mutation.

- `VideoCandidateRanker`:
  - `scoreCandidate` is a pure function over the signals listed below.
  - `collectSignals` reads those signals from the DOM.
  - A video that is already floating always wins, so "toggle" closes it.

  | Signal                   | Effect                      |
  | ------------------------ | --------------------------- |
  | Playing                  | Bonus                       |
  | Visible ratio            | Bonus                       |
  | Area                     | Bonus                       |
  | Fullscreen               | Bonus                       |
  | Primary site player      | Bonus                       |
  | Recent interaction       | Bonus                       |
  | Muted, loop and autoplay | Penalty (thumbnail pattern) |
  | Likely ad                | Penalty                     |
  | No metadata              | Penalty                     |
  | Site disabled PiP        | Penalty                     |
  | Hidden                   | Excluded                    |
  | Under 120×68             | Excluded                    |
  | Ignored by adapter       | Excluded                    |

- `deepQuery` holds the helpers that pierce _open_ shadow roots. They run only on user-initiated actions. Closed shadow roots cannot be reached, by design.

### Site adapters (`src/adapters`)

Generic detection works everywhere. An adapter (`SiteAdapter`) can optionally:

- **ignore** videos (YouTube hover previews);
- mark the **primary** player (`.html5-main-video`);
- provide an **ad heuristic**: generic class and id tokens such as `ad-container`;
- subscribe to **SPA navigation** (`yt-navigate-finish`).

Adapters are added in `SiteAdapterRegistry.ts`.

### Picture-in-Picture (`src/core/pip`)

- `PiPAdapter` is the shared interface (`check`, `enter`, `exit`, `activeVideo`). `NativePiPAdapter` uses `requestPictureInPicture()`, and the video never leaves the page. The Document-PiP enhanced player (Milestone 3) will implement the same interface.
- `PictureInPictureController` never throws.
  - It pre-checks `pictureInPictureEnabled`, `disablePictureInPicture` (respected) and `readyState`.
  - It maps DOMExceptions to `PiPErrorCode`.
  - It combines concurrent requests into one.
  - It reports `enter`/`leave` events.
- `tabActions` serves the popup and the keyboard shortcut. It probes every frame, injects the agent into frames that lack it, picks the frame to act on (the floating one, else the best-scoring one, else the top frame) and toggles there.
- **User activation.** Chrome only opens PiP from a user gesture.
  - Clicking the hover button is a gesture in the page itself.
  - For the popup and the shortcut, a gesture in the extension carries through `scripting.executeScript`. Browser tests show this for an extension-context gesture. The real keyboard shortcut was confirmed by hand in Chrome 158 on macOS (2026-11-27); a real popup click still needs confirming (TESTING.md).
  - If Chrome still refuses, the agent shows an in-page "Click to pop out video" prompt. The user's click on it is a real gesture. Nothing is ever simulated.

### Overlay (`src/components/overlay`)

- One `<floatvideo-ui>` host per frame, appended to `<html>` (outside every player), with a **closed** shadow root and inline `!important` host styles. It causes no layout shifts and is immune to page CSS.
- The host is shown as a **manual popover**, so it sits in the browser's top layer above fullscreen players. It is re-inserted on `fullscreenchange`. Without popover support it falls back to `z-index: 2147483647`, and to re-parenting into the fullscreen element.
- The host has `pointer-events: none`; only the button, prompt and toast receive events. Pointer and mouse events on the button stop propagating, so players don't toggle playback.
- **Hover:** one passive, capture-phase `pointermove` listener on the window, throttled with `requestAnimationFrame`. It hit-tests the pointer against the rectangles of on-screen registered videos, because many players cover the `<video>` with control layers, and chooses the smallest matching video. Grace and idle timers hide the button.
- While the button is visible, scroll and resize events and a ResizeObserver on the target video keep it in place.
- Diagnostics: `data-state="visible|hidden"` and `data-prompt` on the host, used by the browser tests.
- If the host is removed by the page, it re-attaches itself. If a newer FloatVideo copy has mounted its own host, it shuts down.

### Service worker (`entrypoints/background.ts`)

Stateless. All listeners are registered synchronously at the top level.

- **Install and startup:** syncs the registered content script with `permissions.getAll()`. On first install it opens the welcome page.
- **`permissions.onAdded`:** re-syncs, then injects the agent into tabs already open on the newly granted sites.
- **`permissions.onRemoved`:** re-syncs, then broadcasts `access-revoked` (validated), and agents on matching pages destroy themselves.
- **Commands:**
  - `toggle-pip`: toggles PiP in the active tab.
  - `return-to-video-tab`: focuses the tab and window recorded in `storage.session`.
  - `open-settings`: opens the settings page.
- **Messages:** only from our own extension ID, and only after validation (`isContentToBackgroundMessage`).

### Settings (`src/core/storage`)

- Stored in `chrome.storage.local` under `floatvideo:settings`.
- Every read goes through `normalizeSettings`, which never throws, repairs invalid fields and validates hostnames.
- Per-site rules are keyed by the hostname without `www.`.
- Changes reach live agents through `storage.onChanged`.

## Directory layout

```
entrypoints/   background.ts · video-agent.ts (unlisted content script) · popup/ · options/
src/
  adapters/    generic/ · youtube/ · SiteAdapterRegistry.ts · types.ts
  components/  overlay/ (OverlayController, styles, icon) · settings/ (React controls)
  config/      brand.ts (name, links, donation URL)
  core/        agent/ · background/ · detection/ · messaging/ · permissions/ · pip/ · storage/
  hooks/       useSettings.ts
  styles/      tokens.css · controls.css
assets/        icon.svg (source for generated PNG icons)
tests/         unit/ · e2e/ · fixtures/ (HTML pages + self-made media)
scripts/       verify.sh · serve-fixtures.mjs · generate-test-media.mjs
docs/          this folder
```
