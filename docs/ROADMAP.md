# Roadmap

Everything stays free. Reliability comes before adding more features.

| Milestone                  | Scope                                                                                                                                             | Status                                                                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 0 · Foundation             | WXT + React + TS strict, MV3 manifest, lint/format/test tooling, popup, icon, docs, `verify` script                                               | ✅ Done                                                                                                                     |
| 1 · Core pop-out           | Generic detection, ranking, native PiP, popup action, Alt+Shift+P, error handling, dynamic videos                                                 | ✅ Built and automated tests pass; manual check on real sites pending                                                       |
| 2 · Opera-style button     | Isolated overlay, hover detection, animations, positioning, multiple videos, YouTube SPA, per-site on/off                                         | ✅ Built and automated tests pass; manual check on real sites pending                                                       |
| 3 · Enhanced player        | Document PiP, custom controls (play, ±10 s, progress, time, volume, speed 0.5–2×, return, close), keyboard, DOM restoration, native fallback      | ⏸ Waiting for approval                                                                                                      |
| 4 · Automatic behavior     | Opt-in auto pop-out where Chrome allows it (Media Session `enterpictureinpicture`), return on tab switch, per-site preferences, documented limits | Planned                                                                                                                     |
| 5 · Compatibility + extras | More site adapters (Twitch, Vimeo…), iframe improvements, subtitles, playback preferences, multiple-video picker, live-stream checks              | Planned                                                                                                                     |
| 6 · Public release         | Final branding and icons, privacy policy review, store listing, screenshots, permission audit, profiling, release ZIP                             | In progress: listing, screenshots, icons, permission audit, profiling and ZIP done; owner items open (see STORE_LISTING.md) |
| 7 · Post-release           | Feedback via a configured link, fixes, usability                                                                                                  | Planned                                                                                                                     |

Out of scope, permanently:

- Downloading videos.
- Bypassing DRM.
- Blocking ads.
- Screen capture as a workaround.
- Cloud sync, accounts, AI features, or paid features.
