import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.FIXTURE_PORT ?? 4173);

/**
 * Browser integration tests. They load the `e2e` build of the extension
 * (identical to production except it pre-grants http://127.0.0.1 and
 * http://localhost) into Playwright's bundled Chromium. Branded Google Chrome
 * 137+ refuses --load-extension, so it cannot be used here.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
  },
  webServer: {
    command: `node scripts/serve-fixtures.mjs ${PORT}`,
    url: `http://127.0.0.1:${PORT}/index.html`,
    reuseExistingServer: true,
    stdout: 'ignore',
  },
});
