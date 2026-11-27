// `chrome.*` inside worker.evaluate() callbacks runs in the extension's
// service worker; type it with WXT's Chrome API typings.
import type { browser } from 'wxt/browser';

declare global {
  const chrome: typeof browser;
}
export {};
