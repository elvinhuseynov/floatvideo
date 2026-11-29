import type { Page, Worker } from '@playwright/test';
import {
  buttonPoint,
  expect,
  openFixture,
  overlayState,
  test,
  waitForRegistration,
} from './fixtures';

/**
 * Runs the agent's toggle in the tab from the service worker.
 *
 * Playwright evaluates with `userGesture: true`, and Chrome carries that
 * gesture through `scripting.executeScript` into the page. With
 * `withGesture: false` the call is deferred to a later task so it runs
 * without one, which is what a refused request looks like.
 */
async function toggleFromWorker(worker: Worker, page: Page, withGesture: boolean) {
  const url = page.url();
  return worker.evaluate(
    async ([pageUrl, gesture]) => {
      const run = async () => {
        const [tab] = await chrome.tabs.query({ url: pageUrl.split('?')[0] + '*' });
        const [res] = await chrome.scripting.executeScript({
          target: { tabId: tab!.id! },
          func: async () => {
            const agent = await (globalThis as Record<string, unknown>).__floatvideoAgent;
            return (agent as { toggle(o: object): Promise<unknown> }).toggle({
              promptOnGestureError: true,
            });
          },
        });
        return res?.result as { ok: boolean; error?: string; action?: string };
      };
      if (gesture) return run();
      return new Promise<Awaited<ReturnType<typeof run>>>((resolve) =>
        setTimeout(() => resolve(run()), 6000),
      );
    },
    [url, withGesture] as const,
  );
}

async function statusFromWorker(worker: Worker, page: Page) {
  const url = page.url();
  return worker.evaluate(async (pageUrl) => {
    const [tab] = await chrome.tabs.query({ url: pageUrl.split('?')[0] + '*' });
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab!.id!, allFrames: true },
      func: async () => {
        const agent = await (globalThis as Record<string, unknown>).__floatvideoAgent;
        return agent ? (agent as { status(): unknown }).status() : null;
      },
    });
    return results.map((r) => ({
      frameId: r.frameId,
      status: r.result as Record<string, unknown> | null,
    }));
  }, url);
}

const pipElementId = (page: Page) =>
  page.evaluate(() => {
    const el = document.pictureInPictureElement;
    if (!el) return null;
    // Retargeted to the shadow host for shadow-DOM videos.
    return el.id || el.localName;
  });

test.describe('extension basics', () => {
  test('manifest requests only the expected permissions', async ({ worker }) => {
    const manifest = await worker.evaluate(() => chrome.runtime.getManifest());
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.permissions?.sort()).toEqual(['activeTab', 'scripting', 'storage']);
    expect(manifest.optional_host_permissions).toEqual(['*://*/*']);
    expect(manifest.content_scripts).toBeUndefined();
  });

  test('registers the content script for granted sites only', async ({ worker }) => {
    await waitForRegistration(worker);
    const scripts = await worker.evaluate(() => chrome.scripting.getRegisteredContentScripts());
    expect(scripts).toHaveLength(1);
    expect(scripts[0]!.matches?.sort()).toEqual(['http://127.0.0.1/*', 'http://localhost/*']);
    expect(scripts[0]!.allFrames).toBe(true);
  });

  test('popup and settings pages render', async ({ context, extensionId }) => {
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${extensionId}/popup.html`);
    await expect(popup.getByText('FloatVideo', { exact: true })).toBeVisible();
    const options = await context.newPage();
    await options.goto(`chrome-extension://${extensionId}/options.html?welcome=1`);
    await expect(options.getByRole('heading', { name: 'Welcome to FloatVideo' })).toBeVisible();
    await expect(options.getByRole('heading', { name: 'Privacy' })).toBeVisible();
    await expect(options.getByText('Support development')).toHaveCount(0); // no donation URL configured
  });

  test('opens the welcome page on install', async ({ context, worker }) => {
    void worker;
    await expect
      .poll(() =>
        context
          .pages()
          .map((p) => p.url())
          .some((u) => u.includes('options.html?welcome=1')),
      )
      .toBe(true);
  });
});

test.describe('hover button', () => {
  test.beforeEach(async ({ worker }) => {
    await waitForRegistration(worker);
  });

  test('appears on hover, one host only, and pops the video out', async ({ page }) => {
    await openFixture(page, 'single.html');
    await expect(page.locator('floatvideo-ui')).toHaveCount(1);
    expect(await overlayState(page)).toBe('hidden');

    const video = page.locator('#main');
    const box = (await video.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect.poll(() => overlayState(page)).toBe('visible');

    const point = await buttonPoint(page, '#main');
    await page.mouse.move(point.x, point.y);
    await page.mouse.click(point.x, point.y);
    await expect.poll(() => pipElementId(page)).toBe('main');

    // Toggle back with the same button (now "Return video to page").
    await page.mouse.click(point.x, point.y);
    await expect.poll(() => pipElementId(page)).toBeNull();
  });

  test('clicking the button does not toggle site playback underneath', async ({ page }) => {
    await openFixture(page, 'single.html');
    await page.evaluate(() => {
      (window as unknown as { clicks: number }).clicks = 0;
      document.querySelector('.layer')!.addEventListener('click', () => {
        (window as unknown as { clicks: number }).clicks++;
      });
    });
    const box = (await page.locator('#main').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect.poll(() => overlayState(page)).toBe('visible');
    const point = await buttonPoint(page, '#main');
    await page.mouse.click(point.x, point.y);
    expect(await page.evaluate(() => (window as unknown as { clicks: number }).clicks)).toBe(0);
  });

  test('hides when the pointer leaves the video', async ({ page }) => {
    await openFixture(page, 'single.html');
    const box = (await page.locator('#main').boundingBox())!;
    await page.mouse.move(box.x + 50, box.y + 50);
    await expect.poll(() => overlayState(page)).toBe('visible');
    await page.mouse.move(box.x + box.width + 100, box.y + box.height + 100);
    await expect.poll(() => overlayState(page)).toBe('hidden');
  });

  test('stays out of the way while the video is in full screen', async ({ page }) => {
    await openFixture(page, 'single.html');
    const video = page.locator('#main');
    // A real click gives the page the user activation that full screen needs.
    await page.mouse.click(5, 5);
    await page.evaluate(() => document.querySelector('#main')!.parentElement!.requestFullscreen());
    await expect.poll(() => page.evaluate(() => document.fullscreenElement !== null)).toBe(true);

    const vp = page.viewportSize()!;
    for (let i = 0; i < 5; i++) await page.mouse.move(vp.width / 2 + i * 20, vp.height / 2);
    await page.waitForTimeout(400);
    expect(await overlayState(page)).toBe('hidden');

    await page.evaluate(() => document.exitFullscreen());
    await expect.poll(() => page.evaluate(() => document.fullscreenElement)).toBeNull();
    const box = (await video.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.move(box.x + box.width / 2 + 10, box.y + box.height / 2);
    await expect.poll(() => overlayState(page)).toBe('visible');
  });

  test('works for a video inside an open shadow root', async ({ page }) => {
    await openFixture(page, 'shadow.html');
    const box = (await page.locator('#host').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.move(box.x + box.width / 2 + 5, box.y + box.height / 2 + 5);
    await expect.poll(() => overlayState(page)).toBe('visible');
    const point = await buttonPoint(page, '#host');
    await page.mouse.click(point.x, point.y);
    await expect.poll(() => pipElementId(page)).toBe('host');
  });

  test('works for dynamically inserted videos', async ({ page }) => {
    await page.goto('/dynamic.html');
    await page.locator('#slot video').first().waitFor();
    await page.waitForFunction(
      () => (document.querySelector('#slot video') as HTMLVideoElement).readyState >= 1,
    );
    const box = (await page.locator('#slot video').first().boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect.poll(() => overlayState(page)).toBe('visible');
  });

  test('keeps a single host across SPA navigations', async ({ page }) => {
    await openFixture(page, 'spa.html');
    for (const n of [2, 3, 2, 1]) {
      await page.getByRole('link', { name: `Page ${n}` }).click();
      await page.waitForFunction(
        () => (document.querySelector('#app video') as HTMLVideoElement).readyState >= 1,
      );
      const box = (await page.locator('#app video').boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await expect.poll(() => overlayState(page)).toBe('visible');
    }
    await expect(page.locator('floatvideo-ui')).toHaveCount(1);
  });

  test('follows the video while scrolling', async ({ page }) => {
    await openFixture(page, 'scroll.html');
    await page.locator('#main').scrollIntoViewIfNeeded();
    const box = (await page.locator('#main').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect.poll(() => overlayState(page)).toBe('visible');
    await page.mouse.wheel(0, 120);
    await page.mouse.move(box.x + box.width / 2 + 3, box.y + box.height / 2);
    const point = await buttonPoint(page, '#main');
    await page.mouse.click(point.x, point.y);
    await expect.poll(() => pipElementId(page)).toBe('main');
  });
});

test.describe('selection and fallbacks', () => {
  test.beforeEach(async ({ worker }) => {
    await waitForRegistration(worker);
  });

  test('ranks the main video above banners, thumbnails and hidden videos', async ({
    page,
    worker,
  }) => {
    await openFixture(page, 'multiple.html');
    const [top] = await statusFromWorker(worker, page);
    const candidate = top!.status!.candidate as { width: number };
    const mainWidth = (await page.locator('#main').boundingBox())!.width;
    expect(Math.abs(candidate.width - mainWidth)).toBeLessThan(2);

    await openFixture(page, 'hidden.html');
    const [hidden] = await statusFromWorker(worker, page);
    const visibleWidth = (await page.locator('#visible').boundingBox())!.width;
    expect(
      Math.abs((hidden!.status!.candidate as { width: number }).width - visibleWidth),
    ).toBeLessThan(2);
  });

  test('respects disablePictureInPicture', async ({ page, worker }) => {
    await openFixture(page, 'disabled.html');
    const [top] = await statusFromWorker(worker, page);
    expect(top!.status!.blocker).toBe('disabled-by-site');
    const box = (await page.locator('#optout').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect.poll(() => overlayState(page)).toBe('visible');
    const point = await buttonPoint(page, '#optout');
    await page.mouse.click(point.x, point.y);
    expect(await pipElementId(page)).toBeNull();
  });

  test('a user gesture in the extension carries through executeScript', async ({
    page,
    worker,
  }) => {
    await openFixture(page, 'single.html');
    const result = await toggleFromWorker(worker, page, true);
    expect(result).toEqual({ ok: true, action: 'entered' });
    expect(await pipElementId(page)).toBe('main');
  });

  test('without a user gesture: shows the in-page prompt, which then works', async ({
    page,
    worker,
  }) => {
    await openFixture(page, 'single.html');
    const result = await toggleFromWorker(worker, page, false);
    expect(result).toMatchObject({ ok: false, error: 'needs-user-gesture' });
    expect(await pipElementId(page)).toBeNull();
    await expect(page.locator('floatvideo-ui')).toHaveAttribute('data-prompt', '');
    // The prompt is centered over the video; its action button is on the left part of the pill.
    const box = (await page.locator('#main').boundingBox())!;
    await page.mouse.click(box.x + box.width / 2 - 30, box.y + box.height / 2);
    await expect.poll(() => pipElementId(page)).toBe('main');
    await expect(page.locator('floatvideo-ui')).not.toHaveAttribute('data-prompt', '');
  });

  test('finds videos in same-origin and cross-origin iframes', async ({ page, worker }) => {
    await page.goto('/iframe.html');
    await page.waitForFunction(() => document.querySelectorAll('iframe').length === 2);
    await expect
      .poll(
        async () =>
          (await statusFromWorker(worker, page)).filter((f) => f.status?.candidate).length,
      )
      .toBe(2);
    const frame = page.frameLocator('#same');
    const box = (await frame.locator('video').boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect
      .poll(() => frame.locator('floatvideo-ui').getAttribute('data-state'))
      .toBe('visible');
  });

  test('turning a site off removes the overlay live', async ({ page, worker }) => {
    await openFixture(page, 'single.html');
    await expect(page.locator('floatvideo-ui')).toHaveCount(1);
    await worker.evaluate(async () => {
      const key = 'floatvideo:settings';
      const current = (await chrome.storage.local.get(key))[key] ?? {};
      await chrome.storage.local.set({
        [key]: { ...current, sites: { '127.0.0.1': { enabled: false } } },
      });
    });
    await expect(page.locator('floatvideo-ui')).toHaveCount(0);
    const [top] = await statusFromWorker(worker, page);
    expect(top!.status!.blocker).toBe('site-disabled');
    await worker.evaluate(() => chrome.storage.local.remove('floatvideo:settings'));
  });
});
