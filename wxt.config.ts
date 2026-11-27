import { defineConfig } from 'wxt';
import { BRAND } from './src/config/brand';

// https://wxt.dev/api/config.html
export default defineConfig({
  modules: ['@wxt-dev/module-react', '@wxt-dev/auto-icons'],
  // Visible output folder (macOS file pickers hide dot-folders such as .output).
  outDir: 'dist',
  // Explicit imports keep the code readable outside WXT and easy to unit test.
  imports: false,
  autoIcons: {
    baseIconPath: 'assets/icon.svg',
    developmentIndicator: 'overlay',
  },
  // Branded Google Chrome 137+ ignores --load-extension, so automatic browser
  // launching does not work there. Load `dist/chrome-mv3-dev` unpacked instead.
  webExt: {
    disabled: true,
  },
  manifest: ({ mode }) => ({
    name: BRAND.name,
    description: BRAND.description,
    minimum_chrome_version: '116',
    permissions: ['storage', 'activeTab', 'scripting'],
    // The e2e build (used only by automated tests) pre-grants the local fixture
    // server so the content script can be registered without a permission prompt.
    ...(mode === 'e2e' ? { host_permissions: ['http://127.0.0.1/*', 'http://localhost/*'] } : {}),
    // No site access is granted at install. Users opt in per site (or to all
    // sites) from the welcome page, popup or settings.
    optional_host_permissions: ['*://*/*'],
    action: {
      default_title: BRAND.name,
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
