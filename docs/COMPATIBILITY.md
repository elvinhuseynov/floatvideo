# Compatibility matrix

Only **observed** results are recorded here. "Untested" means nobody has tried it yet; it does not mean the feature works.

Legend:

- ✅ works
- ⚠️ partial (see notes)
- ❌ does not work
- — not applicable / not implemented yet
- ? untested

Environment of record:

- macOS (Darwin 25.6), Google Chrome 158 for manual tests.
- Playwright's bundled Chromium (headless) for automated tests.

## Local fixtures (automated, Playwright Chromium, 2026-11-27)

| Fixture                               | Detection          | Overlay button     | Native PiP             | Enhanced PiP | Auto PiP | Subtitles | Restoration          |
| ------------------------------------- | ------------------ | ------------------ | ---------------------- | ------------ | -------- | --------- | -------------------- |
| Single video                          | ✅                 | ✅                 | ✅                     | —            | —        | —         | ✅ (exit via button) |
| Multiple videos                       | ✅ chooses main    | ?                  | ?                      | —            | —        | —         | ?                    |
| Hidden videos                         | ✅ chooses visible | ?                  | ?                      | —            | —        | —         | ?                    |
| Dynamic insertion                     | ✅                 | ✅                 | ?                      | —            | —        | —         | ?                    |
| Same-origin iframe                    | ✅                 | ✅                 | ?                      | —            | —        | —         | ?                    |
| Cross-origin iframe (granted)         | ✅                 | ?                  | ?                      | —            | —        | —         | ?                    |
| Open Shadow DOM                       | ✅                 | ✅                 | ✅                     | —            | —        | —         | ?                    |
| SPA navigation                        | ✅                 | ✅ one host        | ?                      | —            | —        | —         | ?                    |
| Scrolling page                        | ✅                 | ✅                 | ✅                     | —            | —        | —         | ?                    |
| `disablePictureInPicture`             | ✅ reported        | ✅ (shows message) | ✅ refused (by design) | —            | —        | —         | —                    |
| No user gesture (popup/shortcut path) | ✅                 | ✅ prompt          | ✅ after prompt click  | —            | —        | —         | ?                    |

The automated tests check that Chromium entered PiP (`document.pictureInPictureElement`). They do not check window behaviour at the OS level.

## Real websites (manual, Chrome 158 on macOS)

Partly tested on 2026-11-27 (YouTube only). The rest needs the manual pass in [TESTING.md](TESTING.md), sections B–E.

| Site                           | Detection | Overlay button                                                     | Native PiP | Enhanced PiP | Auto PiP | Subtitles | Restoration      | Notes                                                                                                                                                                           |
| ------------------------------ | --------- | ------------------------------------------------------------------ | ---------- | ------------ | -------- | --------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| YouTube (watch)                | ✅        | ✅ top center; theater mode, fresh loads and in-page navigation OK | ✅         | —            | —        | —         | ✅ keeps playing | Floating window keeps playing the next video when you switch videos (YouTube reuses the element). ⌥⇧P confirmed by hand. Home-page previews and the popup button still to check |
| YouTube Shorts                 | ?         | ?                                                                  | ?          | —            | —        | —         | ?                |                                                                                                                                                                                 |
| YouTube embed (3rd-party page) | ?         | ?                                                                  | ?          | —            | —        | —         | ?                | Needs access to youtube.com _and_ the embedding site                                                                                                                            |
| Vimeo                          | ?         | ?                                                                  | ?          | —            | —        | —         | ?                |                                                                                                                                                                                 |
| Twitch (live)                  | ?         | ?                                                                  | ?          | —            | —        | —         | ?                |                                                                                                                                                                                 |
| Twitch (VOD)                   | ?         | ?                                                                  | ?          | —            | —        | —         | ?                |                                                                                                                                                                                 |
| Reddit                         | ?         | ?                                                                  | ?          | —            | —        | —         | ?                |                                                                                                                                                                                 |
| Dailymotion                    | ?         | ?                                                                  | ?          | —            | —        | —         | ?                |                                                                                                                                                                                 |
| X                              | ?         | ?                                                                  | ?          | —            | —        | —         | ?                |                                                                                                                                                                                 |
| Facebook                       | ?         | ?                                                                  | ?          | —            | —        | —         | ?                |                                                                                                                                                                                 |
| Instagram (web)                | ?         | ?                                                                  | ?          | —            | —        | —         | ?                |                                                                                                                                                                                 |
| Online course platforms        | ?         | ?                                                                  | ?          | —            | —        | —         | ?                |                                                                                                                                                                                 |

Windows and Linux: not tested.

## Known platform limits (by design, not bugs)

- Protected media (DRM/EME) and sites that set `disablePictureInPicture` may refuse Picture-in-Picture. FloatVideo does not bypass them.
- Videos in **closed** shadow roots cannot be detected.
- A cross-origin iframe needs site access for the _iframe's_ origin as well as the page's.
- On macOS, the floating window does not appear over apps in **full-screen mode** (they run in their own Space). It does stay on top of normal and maximized windows. Confirmed with VS Code on 2026-11-27. FloatVideo cannot change this: the window belongs to Chrome.
- Chrome pages (`chrome://`), the Chrome Web Store and the built-in PDF viewer don't allow extensions.
