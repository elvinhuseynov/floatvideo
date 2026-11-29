# Chrome Web Store listing

Copy and answers for the Chrome Web Store developer dashboard. Fields marked **TODO (owner)** need information only the project owner has.

## Package

- File: `dist/floatvideo-<version>-chrome.zip`, built with `pnpm zip`. It contains 15 files (about 105 KB): no source maps, no tests and no remote code.
- Version: `0.1.0` (from `package.json`). Bump it before every upload; the store rejects a version it has already seen.
- Minimum Chrome: 119.

## Store listing tab

**Name:** FloatVideo

**Summary** (132 characters max; this one is 83):

> Pop any video out into a floating, always-on-top window. Free, no ads, no tracking.

**Category:** Tools (or the closest Productivity/Tools option the dashboard offers)

**Language:** English

**Description:**

> Watch videos while you work. FloatVideo pops a video out of the page into a floating window that stays on top of your other windows, so you can keep watching while you switch tabs, write, code or browse.
>
> HOW IT WORKS
> • Hover over a video and click the small button at the top.
> • Or click the FloatVideo toolbar icon, or press Alt+Shift+P (⌥⇧P on Mac).
> • Move and resize the floating window anywhere. Click the button again to bring the video back.
>
> FEATURES
> • A minimal pop-out button that appears only when you hover a video
> • Picks the main video on pages with several videos, and skips muted background loops and thumbnails
> • Works with videos that load later, inside embedded players, and on single-page sites
> • Customize the button's position, size, opacity and visibility
> • Stays out of the way in full screen (you can turn it back on)
> • Turn FloatVideo off for any site with one click
> • Keyboard shortcut you can change in Chrome's settings
>
> PRIVACY FIRST
> • No ads, no tracking, no analytics, no accounts
> • Nothing is sent anywhere; your preferences stay on your device
> • No website access at install: you choose the sites where the hover button may appear. The toolbar button and shortcut work on any page without permanent access.
>
> FREE FOREVER
> Every feature is free. FloatVideo is supported only by voluntary donations.
>
> Note: some websites turn off Picture-in-Picture or use protected (DRM) video; FloatVideo respects that. On macOS, the floating window can't appear over apps in full-screen mode.

**Graphic assets** (in `store/`, regenerate with `pnpm icons` and `pnpm store:screenshots`):

| Asset                    | File                                   | Notes                                            |
| ------------------------ | -------------------------------------- | ------------------------------------------------ |
| Store icon 128×128       | `public/icons/128.png`                 | 96 px artwork with 16 px transparent padding     |
| Screenshot 1             | `store/screenshots/1-hover-button.png` | Hover button and tooltip on a demo page          |
| Screenshot 2             | `store/screenshots/2-popup.png`        | Toolbar popup with a detected video              |
| Screenshot 3             | `store/screenshots/3-welcome.png`      | Welcome page with the site-access choices        |
| Screenshot 4             | `store/screenshots/4-settings.png`     | Button settings                                  |
| Screenshot 5             | **TODO (owner)**: capture by hand      | The floating window over another app (see below) |
| Small promo tile 440×280 | `store/promo-small-440x280.png`        |                                                  |

All screenshots use a self-made demo page with a synthetic animation, so they contain no third-party content or trademarks.

### Capturing screenshot 5 (the floating window)

The automated screenshots can't capture the floating window, because it belongs to the operating system. Capture it by hand:

1. Set the screen or a window to an exact 1280×800 area. Simplest: run `pnpm fixtures`, then open http://127.0.0.1:4173/store-demo.html in Chrome after granting FloatVideo access to `127.0.0.1` in the popup.
2. Pop out the demo video, then place the floating window over a neutral app, such as a text editor with placeholder text. Avoid personal data, other brands and real people.
3. Press ⌘⇧4, then Space, to capture a window, or ⌘⇧5 to capture a 1280×800 region. Save it as `store/screenshots/5-floating-window.png`.
4. Check the size: `sips -g pixelWidth -g pixelHeight store/screenshots/5-floating-window.png` should report 1280×800. If it doesn't, resize with `sips -z 800 1280 <file>`.

## Privacy practices tab

**Single purpose description:**

> FloatVideo lets the user watch a web page's video in a floating Picture-in-Picture window while using other tabs and apps.

**Permission justifications:**

| Permission                            | Justification to paste                                                                                                                                                                                                                                                                        |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage`                             | Saves the user's FloatVideo preferences (button position, size and opacity; sites where FloatVideo is turned off) locally on the device.                                                                                                                                                      |
| `activeTab`                           | When the user clicks the toolbar button or presses the keyboard shortcut, FloatVideo temporarily accesses the current tab to find its video and open it in Picture-in-Picture. No permanent access is needed for this.                                                                        |
| `scripting`                           | Runs FloatVideo's small in-page script, which finds video elements and shows the pop-out button. It runs on sites the user explicitly allowed, or on the current tab when the user asks via the toolbar button or shortcut.                                                                   |
| Host permissions (optional `*://*/*`) | Optional and requested only when the user chooses. None are granted at install. The user picks popular video sites, all websites, or individual sites, so the hover pop-out button can appear there. FloatVideo only looks for `<video>` elements; it does not read or transmit page content. |

**Remote code:** No, I am not using remote code. All JavaScript is bundled in the package.

**Data usage:** tick none of the data categories. FloatVideo collects no user data. Then tick all three certifications:

- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

**Privacy policy URL:** https://float-video.netlify.app/ (Netlify, serving `privacy-site/index.html`). Use elvin.huseinov@outlook.com as the listing's support email too.

To update the policy: edit `privacy-site/index.html`, then drag the `privacy-site` folder onto the site's Deploys page in Netlify. Keep `privacy-site/index.html` and `PRIVACY_POLICY.md` in sync, and redeploy the page when the policy changes.

## Distribution tab

- Visibility: start with **Unlisted** for a final check by link, then switch to **Public**.
- Regions: all.
- Pricing: free. There are no in-app purchases.

## Trademarks

- Don't use Google trademarks (YouTube, Chrome) or other companies' marks in the extension's name or icon. If the description names a site, use referential wording such as "Works with YouTube™".
- Icon: original artwork, PNG, 96 px artwork with 16 px transparent padding, no border. This matches the store's image guidelines.
- Name: no extension is named exactly "FloatVideo" (checked 2026-11-27), but similar names exist ("Floating Video", "Floating Video Pro"). To rename, edit `src/config/brand.ts`.

## Account (owner only)

Publishing needs a Chrome Web Store developer account registered by the owner, with Google's one-time registration fee. FloatVideo's tooling never creates accounts or submits anything.

## Pre-submission checklist

- [ ] `pnpm verify` passes.
- [ ] Manual checks in TESTING.md done (at least sections B–D) and recorded in COMPATIBILITY.md.
- [ ] Version bumped in `package.json`; CHANGELOG updated.
- [ ] `pnpm zip`, then load the unzipped package with "Load unpacked" for one last sanity check.
- [ ] Optional: donation URL (and repository and bug-report links) set in `src/config/brand.ts`.
- [x] Contact email added to `PRIVACY_POLICY.md`.
- [x] Privacy policy published at a public URL (https://float-video.netlify.app/).
- [ ] Screenshot 5 captured.
- [ ] Listing text, permission justifications and privacy answers pasted from this file.
