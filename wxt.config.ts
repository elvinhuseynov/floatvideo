import { defineConfig } from 'wxt';
import { BRAND } from './src/config/brand';

const ICONS = {
  16: 'icons/16.png',
  32: 'icons/32.png',
  48: 'icons/48.png',
  128: 'icons/128.png',
};

// https://wxt.dev/api/config.html
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  // Visible output folder (macOS file pickers hide dot-folders such as .output).
  outDir: 'dist',
  // Explicit imports keep the code readable outside WXT and easy to unit test.
  imports: false,
  // Chrome supports <link rel="modulepreload"> natively; skip Vite's fetch-based polyfill.
  vite: () => ({ build: { modulePreload: { polyfill: false } } }),
  // Branded Google Chrome 137+ ignores --load-extension, so automatic browser
  // launching does not work there. Load `dist/chrome-mv3-dev` unpacked instead.
  webExt: {
    disabled: true,
  },
  manifest: ({ mode }) => ({
    name: BRAND.name,
    description: BRAND.description,
    // 119: scripting.registerContentScripts({ matchOriginAsFallback }). Popover API needs 114.
    minimum_chrome_version: '119',
    permissions: ['storage', 'activeTab', 'scripting'],
    // The e2e build (used only by automated tests) pre-grants the local fixture
    // server so the content script can be registered without a permission prompt.
    ...(mode === 'e2e' ? { host_permissions: ['http://127.0.0.1/*', 'http://localhost/*'] } : {}),
    // Store-screenshot build only: a reserved example domain served locally.
    ...(mode === 'screenshots' ? { host_permissions: ['http://demo.floatvideo.example/*'] } : {}),
    // No site access is granted at install. Users opt in per site (or to all
    // sites) from the welcome page, popup or settings.
    optional_host_permissions: ['*://*/*'],
    // Rendered from assets/icon.svg by `pnpm icons` (scripts/generate-icons.mjs).
    icons: ICONS,
    action: {
      default_title: BRAND.name,
      default_icon: ICONS,
    },
    commands: {
      'toggle-pip': {
        suggested_key: { default: 'Alt+Shift+P' },
        description: 'Pop out the current video (or close the pop-out)',
      },
      'return-to-video-tab': {
        description: 'Return to the tab of the floating video',
      },
      'open-settings': {
        description: 'Open FloatVideo settings',
      },
    },
  }),
});
