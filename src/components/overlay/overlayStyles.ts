/** Styles live inside a closed shadow root, so page CSS cannot reach them. */
export const OVERLAY_CSS = `
:host { all: initial; }
.root {
  --fv-bg: rgba(18, 18, 22, 0.72);
  --fv-bg-hover: rgba(30, 30, 36, 0.9);
  --fv-border: rgba(255, 255, 255, 0.16);
  --fv-border-hover: rgba(255, 255, 255, 0.34);
  --fv-fg: #ffffff;
  --fv-focus: #8ab4ff;
  --fv-accent: #7c5cff;
  --fv-opacity: 1;
  --fv-h: 32px;
  --fv-w: 46px;
  --fv-icon: 20px;
  --fv-radius: 9px;
  --fv-fade: 160ms;
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  color: var(--fv-fg);
}
.root[data-size="small"] { --fv-h: 26px; --fv-w: 38px; --fv-icon: 16px; --fv-radius: 7px; }
.root[data-size="large"] { --fv-h: 40px; --fv-w: 58px; --fv-icon: 24px; --fv-radius: 11px; }

.btn {
  position: fixed;
  top: 0;
  left: 0;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--fv-w);
  height: var(--fv-h);
  margin: 0;
  padding: 0;
  border: 1px solid var(--fv-border);
  border-radius: var(--fv-radius);
  background: var(--fv-bg);
  -webkit-backdrop-filter: blur(10px) saturate(140%);
  backdrop-filter: blur(10px) saturate(140%);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.06);
  color: var(--fv-fg);
  cursor: pointer;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  outline: none;
  will-change: transform, opacity;
  transition:
    opacity var(--fv-fade) ease,
    visibility 0s linear var(--fv-fade),
    background-color 120ms ease,
    border-color 120ms ease,
    scale 120ms ease;
}
.btn[data-visible] {
  opacity: var(--fv-opacity);
  visibility: visible;
  pointer-events: auto;
  transition:
    opacity var(--fv-fade) ease,
    visibility 0s,
    background-color 120ms ease,
    border-color 120ms ease,
    scale 120ms ease;
}
.btn:hover { background: var(--fv-bg-hover); border-color: var(--fv-border-hover); opacity: 1; }
.btn:active { scale: 0.95; }
.btn:focus-visible { opacity: 1; box-shadow: 0 0 0 2px #000, 0 0 0 4px var(--fv-focus); }
.btn[data-active] { background: var(--fv-accent); border-color: rgba(255, 255, 255, 0.4); }
.btn svg { width: var(--fv-icon); height: var(--fv-icon); display: block; pointer-events: none; }

.tip {
  position: absolute;
  top: calc(100% + 7px);
  left: 50%;
  translate: -50% 0;
  white-space: nowrap;
  font: 500 12px/1.2 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  letter-spacing: 0.01em;
  padding: 5px 8px;
  border-radius: 6px;
  background: rgba(10, 10, 12, 0.92);
  color: #fff;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.3);
  opacity: 0;
  pointer-events: none;
  transition: opacity 120ms ease 350ms;
}
.root[data-position="top-left"] .tip { left: 0; translate: 0 0; }
.root[data-position="top-right"] .tip { left: auto; right: 0; translate: 0 0; }
.btn:hover .tip, .btn:focus-visible .tip { opacity: 1; }

.prompt, .toast {
  position: fixed;
  top: 0;
  left: 0;
  box-sizing: border-box;
  display: none;
  align-items: center;
  gap: 8px;
  max-width: min(360px, 90vw);
  padding: 8px 10px 8px 14px;
  border: 1px solid var(--fv-border);
  border-radius: 12px;
  background: rgba(18, 18, 22, 0.9);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.4);
  font: 500 13px/1.35 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  color: #fff;
  pointer-events: auto;
}
.prompt[data-visible], .toast[data-visible] { display: flex; animation: fv-in var(--fv-fade) ease; }
.toast { padding: 8px 14px; pointer-events: none; }
.prompt-action {
  all: unset;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 8px;
  background: var(--fv-accent);
  color: #fff;
  font: 600 13px/1.2 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  cursor: pointer;
}
.prompt-action svg { width: 16px; height: 16px; }
.prompt-action:hover { filter: brightness(1.1); }
.prompt-action:focus-visible, .prompt-close:focus-visible { outline: 2px solid var(--fv-focus); outline-offset: 2px; }
.prompt-close {
  all: unset;
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  color: rgba(255, 255, 255, 0.75);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}
.prompt-close:hover { background: rgba(255, 255, 255, 0.1); color: #fff; }

@keyframes fv-in { from { opacity: 0; } to { opacity: 1; } }

.root[data-animations="off"] *, .root[data-animations="off"] { transition: none !important; animation: none !important; }
@media (prefers-reduced-motion: reduce) {
  .root * { transition: none !important; animation: none !important; }
}
@media (forced-colors: active) {
  .btn, .prompt, .toast { border: 1px solid CanvasText; background: Canvas; color: CanvasText; }
}
`;

/** Inline host styles, `!important` so page CSS (even `* {…!important}`) cannot move it. */
export const HOST_STYLE = [
  'all: initial',
  'position: fixed',
  'top: 0',
  'left: 0',
  'right: auto',
  'bottom: auto',
  'width: 0',
  'height: 0',
  'min-width: 0',
  'min-height: 0',
  'max-width: none',
  'max-height: none',
  'margin: 0',
  'padding: 0',
  'border: 0',
  'background: transparent',
  'overflow: visible',
  'pointer-events: none',
  'z-index: 2147483647',
  'display: block',
  'contain: style',
  'color-scheme: normal',
]
  .map((rule) => `${rule} !important`)
  .join('; ');
