#!/usr/bin/env node
/* global chrome -- used inside callbacks that run in the extension and its pages */
// Captures Chrome Web Store screenshots (1280x800) of the real extension UI,
// using the e2e build in Playwright's Chromium and the self-made demo page
// tests/fixtures/store-demo.html (no third-party content).
//
// Run with `pnpm store:screenshots` (builds the production and the
// `screenshots` variants first). The demo page is served from a local file
// under the reserved domain demo.floatvideo.example; no network is used.
//
// The floating Picture-in-Picture window itself is an OS window that
// headless Chromium cannot capture; take that shot by hand (docs/STORE_LISTING.md).
import { chromium } from '@playwright/test';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const OUT = resolve('store/screenshots');
const EXT = resolve('dist/chrome-mv3-screenshots');
const PROD = resolve('dist/chrome-mv3');
const DEMO = 'http://demo.floatvideo.example/sunset-lake';
const DEMO_FILE = resolve('tests/fixtures/store-demo.html');
const W = 1280;
const H = 800;
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'fv-shots-')), {
  channel: 'chromium',
  headless: true,
  viewport: { width: W, height: H },
  deviceScaleFactor: 1,
  colorScheme: 'dark',
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});
await context.route('http://demo.floatvideo.example/**', (route) =>
  route.fulfill({ path: DEMO_FILE, contentType: 'text/html; charset=utf-8' }),
);
let [worker] = context.serviceWorkers();
worker ??= await context.waitForEvent('serviceworker');
const extensionId = new URL(worker.url()).host;
await sleep(800); // let the content script registration settle

// 1. Hover button with tooltip over the demo video.
const page = await context.newPage();
await page.goto(DEMO);
await page.waitForFunction(() => document.querySelector('video').readyState >= 2);
await sleep(1200);
const box = await page.locator('#main').boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + 200);
await sleep(300);
await page.mouse.move(box.x + box.width / 2, box.y + 12 + 16);
await sleep(900);
await page.screenshot({ path: join(OUT, '1-hover-button.png') });

// 2. Popup over the page. The popup normally reads the active tab; point it at
//    the demo tab so it shows that page's real status.
await page.mouse.move(W - 50, H - 50);
await sleep(3000); // button fades out after inactivity
const background = await page.screenshot();
const demoTab = await worker.evaluate(async () => {
  const [tab] = await chrome.tabs.query({ url: 'http://demo.floatvideo.example/*' });
  return tab;
});
const popup = await context.newPage();
await popup.addInitScript((tab) => {
  const original = chrome.tabs.query.bind(chrome.tabs);
  chrome.tabs.query = async (q) => (q && q.active ? [tab] : original(q));
}, demoTab);
await popup.setViewportSize({ width: 320, height: 600 });
await popup.goto(`chrome-extension://${extensionId}/popup.html`);
await popup.getByText('Video detected').waitFor();
await sleep(400);
const popupBox = await popup.locator('main.popup').boundingBox();
const popupPng = await popup.screenshot({
  clip: { x: 0, y: 0, width: 320, height: Math.ceil(popupBox.height) },
});
const ph = Math.ceil(popupBox.height);
const radius = 12;
const mask = Buffer.from(
  `<svg width="320" height="${ph}"><rect width="320" height="${ph}" rx="${radius}" fill="#fff"/></svg>`,
);
const roundedPopup = await sharp(popupPng)
  .composite([{ input: mask, blend: 'dest-in' }])
  .png()
  .toBuffer();
const shadow = await sharp({
  create: { width: 360, height: ph + 40, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
})
  .composite([
    {
      input: Buffer.from(
        `<svg width="360" height="${ph + 40}"><rect x="20" y="24" width="320" height="${ph}" rx="${radius}" fill="rgba(0,0,0,0.55)"/></svg>`,
      ),
    },
  ])
  .blur(10)
  .png()
  .toBuffer();
const px = W - 320 - 24;
const py = 16;
await sharp(background)
  .composite([
    { input: shadow, left: px - 20, top: py - 20 },
    { input: roundedPopup, left: px, top: py },
  ])
  .png()
  .toFile(join(OUT, '2-popup.png'));
await popup.close();

await context.close();

// 3–4. Settings pages from the production build (no pre-granted sites).
const prod = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'fv-shots-')), {
  channel: 'chromium',
  headless: true,
  viewport: { width: W, height: H },
  deviceScaleFactor: 1,
  colorScheme: 'dark',
  args: [`--disable-extensions-except=${PROD}`, `--load-extension=${PROD}`],
});
let [prodWorker] = prod.serviceWorkers();
prodWorker ??= await prod.waitForEvent('serviceworker');
const prodId = new URL(prodWorker.url()).host;
const options = await prod.newPage();
await options.goto(`chrome-extension://${prodId}/options.html?welcome=1`);
await options.getByRole('heading', { name: /Welcome to/ }).waitFor();
await sleep(400);
await options.screenshot({ path: join(OUT, '3-welcome.png') });

await options.goto(`chrome-extension://${prodId}/options.html#button`);
await options.evaluate(() => document.getElementById('button').scrollIntoView({ block: 'start' }));
await sleep(400);
await options.screenshot({ path: join(OUT, '4-settings.png') });
await prod.close();
console.log(`Screenshots written to ${OUT}`);
