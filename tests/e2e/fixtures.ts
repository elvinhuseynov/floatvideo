import {
  chromium,
  test as base,
  type BrowserContext,
  type Page,
  type Worker,
} from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export const EXTENSION_PATH = resolve('dist/chrome-mv3-e2e');

export const test = base.extend<{
  context: BrowserContext;
  worker: Worker;
  extensionId: string;
}>({
  // eslint-disable-next-line no-empty-pattern
  context: async ({}, use) => {
    const userDataDir = mkdtempSync(join(tmpdir(), 'floatvideo-e2e-'));
    const context = await chromium.launchPersistentContext(userDataDir, {
      channel: 'chromium',
      headless: process.env.HEADED ? false : true,
      viewport: { width: 1280, height: 800 },
      args: [
        `--disable-extensions-except=${EXTENSION_PATH}`,
        `--load-extension=${EXTENSION_PATH}`,
        '--autoplay-policy=no-user-gesture-required',
      ],
    });
    await use(context);
    await context.close();
  },
  worker: async ({ context }, use) => {
    let [worker] = context.serviceWorkers();
    worker ??= await context.waitForEvent('serviceworker');
    await use(worker);
  },
  extensionId: async ({ worker }, use) => {
    await use(new URL(worker.url()).host);
  },
});

export const expect = test.expect;

/** Waits until the dynamically registered content script is active. */
export async function waitForRegistration(worker: Worker): Promise<void> {
  await expect
    .poll(() =>
      worker.evaluate(async () =>
        (await chrome.scripting.getRegisteredContentScripts()).map((s) => s.id),
      ),
    )
    .toContain('floatvideo-video-agent');
}

export async function openFixture(page: Page, path: string): Promise<void> {
  await page.goto(`/${path}`);
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll('video')).every(
      (v) => v.readyState >= 1 || v.style.display === 'none',
    ),
  );
}

/** The host element's diagnostic state attribute. */
export function overlayState(page: Page) {
  return page.locator('floatvideo-ui').getAttribute('data-state');
}

/** Expected position of the top-center button for a video locator. */
export async function buttonPoint(page: Page, selector: string) {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error(`no box for ${selector}`);
  const top = Math.max(box.y, 0);
  return { x: box.x + box.width / 2, y: top + 12 + 16 }; // margin + half of the 32px medium button
}
