# Changelog

All notable changes are listed here. The format follows Keep a Changelog, and the project uses semantic versioning.

## [Unreleased]

### Added

- Store listing copy, permission justifications and privacy answers (docs/STORE_LISTING.md).
- Store screenshots and promo tile generated from a self-made demo page (`pnpm store:screenshots`, `pnpm icons`).
- Performance check script (`pnpm perf`).
- Clear messages when Chrome's site-access prompt is declined or fails, and when a pop-out fails.
- The pop-out button hides while a video is in full screen. A new "Show in full screen" setting brings it back; the toolbar button and shortcut work either way.

### Changed

- Minimum Chrome version is now 119 (needed for the content-script registration options used).
- Icons: the 128 px icon now has the 16 px padding the Chrome Web Store asks for.
- Build output moved from `.output/` to `dist/` (macOS file pickers hide dot-folders).

### Fixed

- Clicking a player no longer keeps the pop-out button on screen until focus moved elsewhere; only keyboard focus keeps it up.
- The popup could ask for site access that was already granted, when access had been granted with an exact scheme (for example `http://`).

## [0.1.0] - 2026-11-27 (development build, not published)

### Added

- Project foundation: WXT, React, TypeScript (strict), ESLint, Prettier, Vitest, Playwright, `pnpm verify`.
- Native Picture-in-Picture pop-out with smart video selection, from the hover button, the toolbar popup or Alt+Shift+P.
- Opera GX-style hover button: isolated, top-centered, accessible, configurable (position, size, opacity, visibility, animations).
- Detection of dynamic, shadow-DOM, iframe and single-page-app videos; YouTube adapter.
- Opt-in website access with a welcome page; per-site on/off; settings page.
- In-page "Click to pop out" fallback when Chrome needs a user gesture.
- Privacy policy, architecture, testing and compatibility documentation.
