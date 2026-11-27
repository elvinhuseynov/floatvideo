# Design system

## Principles

- **Quiet:** the UI appears only when needed, never covers content without a reason, and never shows branding over video.
- **Native-feeling:** system font, OS light and dark mode, subtle motion.
- **Accessible:**
  - visible focus rings;
  - text contrast of at least 4.5:1;
  - `prefers-reduced-motion` and forced-colors are respected;
  - every control has an accessible name.

## Tokens (`src/styles/tokens.css`)

| Token                        | Light                   | Dark              | Use                       |
| ---------------------------- | ----------------------- | ----------------- | ------------------------- |
| `--fv-accent`                | #6d4aff                 | #8b72ff           | Primary actions, switches |
| `--fv-bg` / `--fv-bg-subtle` | #fff / #f5f5f8          | #141418 / #1c1c22 | Page / panels             |
| `--fv-border`                | #e3e3ea                 | #2e2e38           | Dividers, outlines        |
| `--fv-fg` / `--fv-fg-muted`  | #16161c / #5d5d6b       | #f1f1f5 / #a3a3b3 | Text                      |
| `--fv-ok` / `--fv-warn`      | #15803d / #a16207       | #4ade80 / #facc15 | Status dots               |
| `--fv-radius-sm/-/-lg`       | 6 / 10 / 14 px          |                   | Corners                   |
| Spacing                      | 4, 8, 12, 16, 24, 32 px |                   | `--fv-space-1…6`          |

## Overlay button (`src/components/overlay/overlayStyles.ts`)

- **Shape:** rounded rectangle.
  - Medium: 46×32 px, 9 px radius, 20 px icon.
  - Small: 38×26 px.
  - Large: 58×40 px.
- **Surface:** `rgba(18,18,22,.72)` with `backdrop-filter: blur(10px) saturate(140%)`, a 1 px `rgba(255,255,255,.16)` border, and the shadow `0 4px 16px rgba(0,0,0,.35)`.
- **Icon:** white Picture-in-Picture glyph (an outlined frame with a filled inner window), built with SVG DOM APIs.
- **States:**
  - Hover: darker surface, brighter border, full opacity.
  - Active: scale 0.95.
  - Focus: 2 px black and 2 px `#8ab4ff` double ring.
  - Floating: accent background, with the label "Return video to page".
- **Placement:** 12 px inside the visible part of the video. Top-center by default; top-left and top-right are optional. The button is clamped to the viewport.
- **Motion:** 160 ms opacity fade. The tooltip appears after 350 ms. There is no motion when reduced motion is on or animations are off.
- **Tooltip:** "Pop out video" in a dark pill, 12 px / 500 weight, below the button.
- **Prompt and toast:**
  - A 12 px-radius dark pill.
  - The prompt has an accent "Click to pop out video" action and a ✕ to dismiss.
  - The toast is a polite live region.

## Popup

- 320 px wide.
- Header: logo, name and a settings icon button.
- Body:
  - a status card with a colour dot (green: video detected; purple: floating; amber: warning; grey: neutral);
  - one full-width primary action;
  - a site card;
  - a footer with the shortcut and the support link.

## Settings

- A two-column layout (navigation and cards) that collapses to one column under 860 px.
- Cards use rows of label and description on the left with a control on the right: a switch, segmented control or range.
