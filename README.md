# FloatVideo

Pop videos out of web pages into a floating, always-on-top window, inspired by Opera GX's video pop-out.
Hover a video, click the small button at the top, and keep watching while you use other tabs and apps.

**Free forever.** No ads, no accounts, no tracking, no premium tier. Supported only by voluntary donations.

> Status: early development (Milestones 0–2 complete, awaiting manual testing). Not yet published.
> See [docs/PROGRESS.md](docs/PROGRESS.md) and [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md).

## Features (current)

- Hover pop-out button over videos: translucent, top-centered and keyboard accessible. Its styles are isolated in a closed shadow root, so the page's CSS can't affect it.
- Native Picture-in-Picture window: always on top and resizable, and it works while Chrome is in the background.
- Smart video selection when a page has several videos: it prefers the playing, visible and large ones, and avoids hidden and tiny videos, muted looping thumbnails and likely ads (heuristic).
- Finds videos that are added later, videos inside open Shadow DOM, videos in iframes (where access is granted), and videos on single-page apps such as YouTube.
- Toolbar popup that shows the page status, a pop-out action and per-site on/off.
- Keyboard shortcut **Alt+Shift+P** (⌥⇧P on macOS) to pop out or return the video. You can change it in Chrome.
- Settings: button position, size, opacity, visibility, animations, site access and shortcuts.
- Privacy-first permissions: no site access at install. You choose: popular video sites, all sites, or per site.

Planned: an enhanced floating player with custom controls (Document Picture-in-Picture), and opt-in automatic pop-out. See [docs/ROADMAP.md](docs/ROADMAP.md).

## Install locally (unpacked)

Requirements: Node.js 22+, pnpm, and Google Chrome 119+.

```bash
pnpm install
pnpm build            # outputs dist/chrome-mv3
```

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the `dist/chrome-mv3` folder.
4. The welcome page opens. Pick where the hover button should appear.
5. Pin FloatVideo to the toolbar from the puzzle-piece menu (optional).

After rebuilding, click the reload icon on the FloatVideo card in `chrome://extensions`, then reload any open video tabs.

## Development

| Command                  | What it does                                                                 |
| ------------------------ | ---------------------------------------------------------------------------- |
| `pnpm dev`               | Dev build with hot reload into `dist/chrome-mv3-dev` (load it unpacked)      |
| `pnpm build`             | Production build into `dist/chrome-mv3`                                      |
| `pnpm zip`               | Production build + `dist/floatvideo-<version>-chrome.zip`                    |
| `pnpm typecheck`         | TypeScript (strict)                                                          |
| `pnpm lint`              | ESLint                                                                       |
| `pnpm format`            | Prettier                                                                     |
| `pnpm test`              | Unit tests (Vitest + happy-dom, mocked browser APIs)                         |
| `pnpm test:e2e`          | Browser integration tests (Playwright Chromium with the extension)           |
| `pnpm fixtures`          | Serves the test pages at http://127.0.0.1:4173                               |
| `pnpm media:generate`    | Regenerates the self-made test video                                         |
| `pnpm verify`            | Everything above, in order (`scripts/verify.sh`)                             |
| `pnpm perf`              | Leak and hover-cost check on local fixtures (`scripts/perf-check.mjs`)       |
| `pnpm icons`             | Renders `public/icons/*.png` and the store promo tile from `assets/icon.svg` |
| `pnpm store:screenshots` | Renders the store screenshots into `store/screenshots/`                      |

Branded Google Chrome 137+ ignores `--load-extension`, so `pnpm dev` does not open a browser automatically. Load the dev build by hand. The browser tests use Playwright's own Chromium (`pnpm exec playwright install chromium`).

## Branding and donations

All names and links live in [`src/config/brand.ts`](src/config/brand.ts). The "Support development" link stays hidden until `donationUrl` is set to a valid `https://` URL. No donation account is configured.

## Documentation

- [Architecture](docs/ARCHITECTURE.md) · [Decisions](docs/DECISIONS.md) · [Design system](docs/DESIGN_SYSTEM.md)
- [Testing](docs/TESTING.md) · [Compatibility](docs/COMPATIBILITY.md) · [Progress](docs/PROGRESS.md) · [Roadmap](docs/ROADMAP.md)
- [Privacy policy](PRIVACY_POLICY.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Third-party notices](THIRD_PARTY_NOTICES.md)
