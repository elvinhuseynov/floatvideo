# Progress

## 2026-11-27 · Milestones 0–2 built, awaiting manual testing

### Done and verified automatically

- Project foundation (WXT 0.21, React 19, TypeScript 6 strict, ESLint, Prettier, Vitest, Playwright, `pnpm verify`).
- MV3 manifest with `storage`, `activeTab` and `scripting` only, plus optional `*://*/*`. There are no install-time host permissions and no static content scripts.
- Dynamic content-script registration that follows granted origins.
- Generic video detection: dynamic insertion, removal and replacement, moves, open Shadow DOM, iframes, and SPA navigation events.
- Candidate ranking (playing, visible, size, fullscreen, interaction, muted/looping thumbnails, ad heuristic, primary player).
- Native PiP: enter and exit, error mapping, request coalescing, respect for `disablePictureInPicture`.
- Hover button: closed shadow DOM, top layer, one host per frame, positioning, hover and idle logic, "always visible" mode, settings applied live.
- In-page "Click to pop out" fallback for when Chrome refuses a request without a user gesture.
- Popup (status, pop out or return, per-site toggle, grant site access, shortcut hint, support link hidden until configured).
- Settings page (welcome flow, general, button, website access, shortcuts, privacy, about).
- Service worker: commands (toggle, return to tab, open settings), permission sync, revocation broadcast, PiP-tab tracking in `storage.session`.
- Tests:
  - 107 unit tests passing.
  - 17 browser integration tests passing in Playwright Chromium. These include real PiP entry and exit on local fixtures.

### Not yet verified

- Real websites (YouTube, Vimeo, Twitch, Reddit…): manual test pending. See TESTING.md.
- Real toolbar-popup click and real Alt+Shift+P carrying the user gesture. The browser tests strongly suggest it works, but it still needs a manual check.
- OS-level PiP window behaviour (always on top, minimized Chrome).
- Windows and Linux.
- Long-session memory profile on YouTube.

### Next

- After your manual test: fix regressions, then Milestone 3 (enhanced player) once approved.
