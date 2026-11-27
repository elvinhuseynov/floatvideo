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

## 2026-11-27 (later) · Smoke test in real Chrome, release prep (Milestone 6) started

### Verified in the owner's Chrome 158 on macOS (YouTube)

- Hover button appears on fresh page loads once site access is granted; positioned top center, including theater mode.
- Pop-out and return via the button; playback continues. In-page navigation keeps a single button and pop-out keeps working.
- When switching videos while one is floating, the floating window keeps playing the new video (YouTube reuses the element), and the button shows "Return video to page".
- The floating window does not appear over macOS full-screen apps (OS/Chrome limitation). If it seems missing, it may be on another Space or display: Mission Control (Control-↑) shows it.

### Fixed

- Silent failures: the settings page now reports declined or failed access prompts, and pop-out failures show a message and log a `[FloatVideo]` line.
- The popup offered access a site already had (when an exact-scheme pattern was granted).
- `minimum_chrome_version` raised to 119 (required by the content-script registration options).

### Release prep done

- Store listing, permission justifications and privacy answers: docs/STORE_LISTING.md.
- Store-compliant icons, four store screenshots and the small promo tile (`pnpm icons`, `pnpm store:screenshots`).
- Permission audit: `storage`, `activeTab`, `scripting`, optional `*://*/*` only. No remote code, `eval` or network calls in the package.
- Performance check (`pnpm perf`): no leaks over 200 navigations; about 0.1 ms of script per hover move.
- Release ZIP: `dist/floatvideo-0.1.0-chrome.zip` (15 files, about 104 KB).

### Open (owner)

- Manual checks: popup button, YouTube home-page previews, other sites. (⌥⇧P confirmed working by the owner.)
- Public privacy-policy URL; optional donation URL; screenshot 5 (floating window); developer account and submission.
- Decided: keep the current icon (it meets the store's image guidelines); contact email set.
